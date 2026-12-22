/**
 * The administrator's door to the rentals tables (odd/tasks/business-model-d2-
 * rentals S1 S3 S5 S8-S11, A3-A6): renters, the hourly rates, one-off rentals,
 * rentals that repeat (and their cancelled dates), rent payments, postponements and
 * agreements with the renter. Class
 * dates of the academy are not here: see coursesAdminAdapter. Only an admin can
 * write (RLS), and the database refuses a clash (OVERLAP), a restricted delete
 * (IN_USE) and a repeat (DUPLICATE); a refusal comes back as a result code and
 * nothing of the error. Every method resolves to a result and never throws;
 * values go in and out as camelCase, times as 'HH:MM' and money as numbers.
 */
import { RESULT_CODES, fail } from '../../../shared/backend/resultCodes';
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from '../../catalog/adapters/requireRows';

const money = (value) => (value === null ? null : Number(value));
const hhmm = (time) => time.slice(0, 5);

// camelCase field -> column. Only the fields a caller gives are written.
const COLUMNS = {
  renter: {
    name: 'name', phone: 'phone', email: 'email', note: 'note',
  },
  rate: {
    roomId: 'room_id', startsAt: 'starts_at', endsAt: 'ends_at', hourlyPrice: 'hourly_price',
  },
  rental: {
    roomId: 'room_id',
    renterId: 'renter_id',
    date: 'date',
    startsAt: 'starts_at',
    endsAt: 'ends_at',
    rent: 'rent',
    note: 'note',
    publicTitle: 'public_title',
  },
  recurring: {
    roomId: 'room_id',
    renterId: 'renter_id',
    weekdays: 'weekdays',
    startsAt: 'starts_at',
    endsAt: 'ends_at',
    startsOn: 'starts_on',
    endsOn: 'ends_on',
    monthlyRent: 'monthly_rent',
    publicTitle: 'public_title',
    note: 'note',
  },
  payment: {
    rentalId: 'rental_id',
    recurringRentalId: 'recurring_rental_id',
    month: 'month',
    amount: 'amount',
    method: 'method',
    paidOn: 'paid_on',
    note: 'note',
  },
  agreement: {
    rentalId: 'rental_id',
    recurringRentalId: 'recurring_rental_id',
    month: 'month',
    text: 'agreement',
    amount: 'amount',
    method: 'method',
    refundedOn: 'refunded_on',
  },
};

const RECURRING_COLUMNS = 'id, room_id, renter_id, weekdays, starts_at, ends_at, starts_on, ends_on, '
  + 'monthly_rent, public_title, note, cancelled_from, cancel_reason';

// Writing the cancellation fields (or clearing them) goes through the same update helper.
const CLEAR_CANCEL = {
  rental: { cancelledAt: 'cancelled_at', cancelReason: 'cancel_reason' },
  recurring: { cancelledFrom: 'cancelled_from', cancelReason: 'cancel_reason' },
};
const CANCELLATION_COLUMNS = {
  recurringRentalId: 'recurring_rental_id', date: 'date', reason: 'reason',
};

const toRow = (columns, fields) => Object.fromEntries(
  Object.entries(columns)
    .filter(([key]) => fields[key] !== undefined)
    .map(([key, column]) => [column, fields[key]]),
);

const idOf = (answer) => ({ id: answer.id });
const done = () => null;
const list = (rows, map) => (rows ?? []).map(map);

export function createRentalsAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);

  const create = (table, columns, fields) => run(
    (client) => client.from(table).insert(toRow(columns, fields)).select('id').single(),
    idOf,
  );
  // An UPDATE or DELETE asks for the ids it touched; none back means NOT_FOUND.
  const update = (table, columns, id, fields) => run(
    async (client) => requireRows(
      await client.from(table).update(toRow(columns, fields)).eq('id', id).select('id'),
    ),
    done,
  );
  const remove = (table, id) => run(
    async (client) => requireRows(await client.from(table).delete().eq('id', id).select('id')),
    done,
  );

  return {
    listRenters: () => run(
      (client) => client.from('renters').select('id, name, phone, email, note').order('name'),
      (rows) => list(rows, (r) => ({
        id: r.id, name: r.name, phone: r.phone, email: r.email, note: r.note,
      })),
    ),
    createRenter: (renter) => create('renters', COLUMNS.renter, renter),
    updateRenter: (id, fields) => update('renters', COLUMNS.renter, id, fields),
    removeRenter: (id) => remove('renters', id),

    listRates: () => run(
      (client) => client
        .from('room_rates')
        .select('id, room_id, starts_at, ends_at, hourly_price')
        .order('starts_at'),
      (rows) => list(rows, (r) => ({
        id: r.id,
        roomId: r.room_id,
        startsAt: hhmm(r.starts_at),
        endsAt: hhmm(r.ends_at),
        hourlyPrice: money(r.hourly_price),
      })),
    ),
    createRate: (rate) => create('room_rates', COLUMNS.rate, rate),
    updateRate: (id, fields) => update('room_rates', COLUMNS.rate, id, fields),
    removeRate: (id) => remove('room_rates', id),

    listRentals: () => run(
      (client) => client
        .from('rentals')
        .select('id, room_id, renter_id, date, starts_at, ends_at, rent, note, public_title, cancelled_at, cancel_reason, renters(name)')
        .order('date')
        .order('starts_at'),
      (rows) => list(rows, (r) => ({
        id: r.id,
        roomId: r.room_id,
        renterId: r.renter_id,
        renterName: r.renters?.name ?? null,
        date: r.date,
        startsAt: hhmm(r.starts_at),
        endsAt: hhmm(r.ends_at),
        rent: money(r.rent),
        note: r.note,
        publicTitle: r.public_title,
        cancelledAt: r.cancelled_at,
        cancelReason: r.cancel_reason,
      })),
    ),
    createRental: (rental) => create('rentals', COLUMNS.rental, rental),
    updateRental: (id, fields) => update('rentals', COLUMNS.rental, id, fields),
    removeRental: (id) => remove('rentals', id),
    /** The record stays and its hours become free; the reason is optional. */
    cancelRental: (id, reason) => update('rentals', CLEAR_CANCEL.rental, id, { cancelledAt: new Date().toISOString(), cancelReason: reason || null }),
    /** OVERLAP when something else took the hours meanwhile. */
    restoreRental: (id) => update('rentals', CLEAR_CANCEL.rental, id, { cancelledAt: null, cancelReason: null }),

    listRecurringRentals: () => run(
      (client) => client
        .from('recurring_rentals')
        .select(`${RECURRING_COLUMNS}, renters(name)`)
        .order('starts_on')
        .order('starts_at'),
      (rows) => list(rows, (r) => ({
        id: r.id,
        roomId: r.room_id,
        renterId: r.renter_id,
        renterName: r.renters?.name ?? null,
        weekdays: r.weekdays,
        startsAt: hhmm(r.starts_at),
        endsAt: hhmm(r.ends_at),
        startsOn: r.starts_on,
        endsOn: r.ends_on,
        monthlyRent: money(r.monthly_rent),
        publicTitle: r.public_title,
        note: r.note,
        cancelledFrom: r.cancelled_from,
        cancelReason: r.cancel_reason,
      })),
    ),
    createRecurringRental: (rental) => create('recurring_rentals', COLUMNS.recurring, rental),
    updateRecurringRental: (id, fields) => update('recurring_rentals', COLUMNS.recurring, id, fields),
    removeRecurringRental: (id) => remove('recurring_rentals', id),
    /** From `from` on it no longer occurs; earlier dates stay. */
    cancelRecurringRental: (id, { from, reason }) => update('recurring_rentals', CLEAR_CANCEL.recurring, id, { cancelledFrom: from, cancelReason: reason || null }),
    restoreRecurringRental: (id) => update('recurring_rentals', CLEAR_CANCEL.recurring, id, { cancelledFrom: null, cancelReason: null }),

    listRecurringCancellations: () => run(
      (client) => client
        .from('recurring_rental_cancellations')
        .select('id, recurring_rental_id, date, reason')
        .order('date'),
      (rows) => list(rows, (r) => ({
        id: r.id, recurringRentalId: r.recurring_rental_id, date: r.date, reason: r.reason,
      })),
    ),
    cancelRecurringDate: ({ recurringRentalId, date, reason }) => create(
      'recurring_rental_cancellations',
      CANCELLATION_COLUMNS,
      {
        recurringRentalId, date, reason,
      },
    ),
    restoreRecurringDate: (id) => remove('recurring_rental_cancellations', id),

    listRentPayments: () => run(
      (client) => client
        .from('rent_payments')
        .select('id, rental_id, recurring_rental_id, month, amount, method, paid_on, note')
        .order('paid_on'),
      (rows) => list(rows, (r) => ({
        id: r.id,
        rentalId: r.rental_id,
        recurringRentalId: r.recurring_rental_id,
        month: r.month,
        amount: money(r.amount),
        method: r.method,
        paidOn: r.paid_on,
        note: r.note,
      })),
    ),
    /** `{rentalId}` or `{recurringRentalId, month}` (first day), plus the payment fields. */
    addRentPayment: async (payment) => {
      const forRental = Boolean(payment.rentalId);
      const forRepeating = Boolean(payment.recurringRentalId && payment.month);
      if (forRental === forRepeating) return fail(RESULT_CODES.INVALID);
      return create('rent_payments', COLUMNS.payment, payment);
    },
    removeRentPayment: (id) => remove('rent_payments', id),

    /** Where each moved rental was, oldest move first. */
    listRentalPostponements: () => run(
      (client) => client
        .from('rental_postponements')
        .select('id, rental_id, old_date, old_starts_at, old_ends_at, reason')
        .order('created_at'),
      (rows) => list(rows, (r) => ({
        id: r.id,
        rentalId: r.rental_id,
        date: r.old_date,
        startsAt: hhmm(r.old_starts_at),
        endsAt: hhmm(r.old_ends_at),
        reason: r.reason,
      })),
    ),
    /** OVERLAP when the room is taken; rent and payments stay. */
    postponeRental: (id, {
      date, startsAt, endsAt, reason = null,
    }) => run(
      (client) => client.rpc('admin_postpone_rental', {
        p_rental_id: id, p_date: date, p_starts_at: startsAt, p_ends_at: endsAt, p_reason: reason,
      }),
      done,
    ),

    listRentAgreements: () => run(
      (client) => client
        .from('rental_agreements')
        .select('id, rental_id, recurring_rental_id, month, agreement, amount, method, refunded_on, created_at')
        .order('created_at'),
      (rows) => list(rows, (r) => ({
        id: r.id,
        rentalId: r.rental_id,
        recurringRentalId: r.recurring_rental_id,
        month: r.month,
        text: r.agreement,
        amount: money(r.amount),
        method: r.method,
        refundedOn: r.refunded_on,
        createdAt: r.created_at,
      })),
    ),
    /** `{rentalId}` or `{recurringRentalId, month}`, the text and, if any, the refund. */
    addRentAgreement: async (agreement) => {
      const forRental = Boolean(agreement.rentalId);
      const forRepeating = Boolean(agreement.recurringRentalId && agreement.month);
      if (forRental === forRepeating) return fail(RESULT_CODES.INVALID);
      return create('rental_agreements', COLUMNS.agreement, agreement);
    },
    removeRentAgreement: (id) => remove('rental_agreements', id),
  };
}

export default createRentalsAdminAdapter;
