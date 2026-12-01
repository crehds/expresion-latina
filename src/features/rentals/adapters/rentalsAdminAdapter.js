/**
 * The administrator's door to the rentals tables (odd/tasks/business-model-d2-
 * rentals S1 S3 S5 S7, A3-A6): renters, the hourly rates, rentals, rent
 * payments, cancelled class dates (with their private reasons) and the agreed
 * monthly rent of a rented course. Only an admin can write (RLS), and the
 * database refuses a clash (OVERLAP), a restricted delete (IN_USE) and a
 * repeat (DUPLICATE); a refusal comes back as a result code and nothing of the
 * error. Every method resolves to a result and never throws; values go in and
 * out as camelCase, times as 'HH:MM' and money as numbers.
 *
 * `cancelClassDate` is not atomic (supabase-js has no transaction): when the
 * reason cannot be stored, the cancellation just inserted is deleted.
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
  },
  payment: {
    rentalId: 'rental_id',
    courseId: 'course_id',
    month: 'month',
    amount: 'amount',
    method: 'method',
    paidOn: 'paid_on',
    note: 'note',
  },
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
        .select('id, room_id, renter_id, date, starts_at, ends_at, rent, note, renters(name)')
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
      })),
    ),
    createRental: (rental) => create('rentals', COLUMNS.rental, rental),
    updateRental: (id, fields) => update('rentals', COLUMNS.rental, id, fields),
    removeRental: (id) => remove('rentals', id),

    listRentPayments: () => run(
      (client) => client
        .from('rent_payments')
        .select('id, rental_id, course_id, month, amount, method, paid_on, note')
        .order('paid_on'),
      (rows) => list(rows, (r) => ({
        id: r.id,
        rentalId: r.rental_id,
        courseId: r.course_id,
        month: r.month,
        amount: money(r.amount),
        method: r.method,
        paidOn: r.paid_on,
        note: r.note,
      })),
    ),
    /** `{rentalId}` or `{courseId, month}` (first of the month), plus the payment fields. */
    addRentPayment: async (payment) => {
      const forRental = Boolean(payment.rentalId);
      const forCourse = Boolean(payment.courseId && payment.month);
      if (forRental === forCourse) return fail(RESULT_CODES.INVALID);
      return create('rent_payments', COLUMNS.payment, payment);
    },
    removeRentPayment: (id) => remove('rent_payments', id),

    listCancellations: () => run(
      (client) => client
        .from('class_cancellations')
        .select('id, course_id, date, starts_at, class_cancellation_reasons(reason)')
        .order('date'),
      (rows) => list(rows, (r) => {
        // A one-to-one embed comes as an object; accept a list too.
        const reason = [r.class_cancellation_reasons].flat()[0]?.reason ?? null;
        return {
          id: r.id, courseId: r.course_id, date: r.date, startsAt: hhmm(r.starts_at), reason,
        };
      }),
    ),
    /** The cancellation, then the reason when given; a failed reason removes the cancellation. */
    cancelClassDate: async ({
      courseId, date, startsAt, reason,
    }) => {
      const created = await run(
        (client) => client
          .from('class_cancellations')
          .insert({ course_id: courseId, date, starts_at: startsAt })
          .select('id')
          .single(),
        idOf,
      );
      if (!created.ok || !reason) return created;
      const stored = await run(
        (client) => client
          .from('class_cancellation_reasons')
          .insert({ cancellation_id: created.data.id, reason }),
        done,
      );
      if (stored.ok) return created;
      await run((client) => client.from('class_cancellations').delete().eq('id', created.data.id), done);
      return stored;
    },
    restoreClassDate: (id) => remove('class_cancellations', id),

    listRentTerms: () => run(
      (client) => client.from('course_rent_terms').select('course_id, monthly_rent'),
      (rows) => list(rows, (r) => ({ courseId: r.course_id, monthlyRent: money(r.monthly_rent) })),
    ),
    /** `null` removes the row (hours x rate); an amount inserts or replaces the course's row. */
    saveRentTerms: (courseId, monthlyRent) => run(
      (client) => (monthlyRent === null
        ? client.from('course_rent_terms').delete().eq('course_id', courseId)
        : client
          .from('course_rent_terms')
          .upsert({ course_id: courseId, monthly_rent: monthlyRent }, { onConflict: 'course_id' })),
      done,
    ),
  };
}

export default createRentalsAdminAdapter;
