/**
 * The rentals of the room (S1, S3, S5, S6, S8-S11, A3-A5): the upcoming and past
 * one-off rentals with their payment status (a cancelled one shows "Cancelado"
 * and owes nothing), the rentals that repeat with their months and dates, a
 * panel to create or edit a rental of either kind (with the clash check), a
 * panel for the payments of a rental or of a month of a repeating one, a panel
 * to cancel with an optional reason, and the hourly rate. Everything is read
 * again after every write; the database stays the authority.
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';

import {
  AdminPage, Button, DataTable, RowActions, SegmentedControl, SlideOver,
} from '../../../components';
import { formatDateOnly } from '../../../shared/dateOnly';
import BackendContext from '../../../shared/backend/BackendContext';
import { todayInLima } from '../../../shared/limaCalendar';
import useCoursesAdmin from '../../catalog/composition/useCoursesAdmin';
import useRentalsAdmin from '../composition/useRentalsAdmin';
import paymentStatus from '../domain/payments';
import { toCents } from '../domain/rent';
import CancelForm from './CancelForm';
import RatesCard from './RatesCard';
import RecurringRentals from './RecurringRentals';
import RentalForm from './RentalForm';
import RentPayments, { money } from './RentPayments';
import RoomAgenda from './RoomAgenda';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

const WHEN = [{ value: 'upcoming', label: copy.UPCOMING }, { value: 'past', label: copy.PAST }];

// The catalog rows read class cancellations in their own shape; the admin reads them
// through the courses service.
const withClassCancellations = (rows, cancellations) => ({
  ...rows,
  classCancellations: cancellations.map((c) => ({
    course_id: c.courseId, date: c.date, starts_at: c.startsAt,
  })),
});

export default function RentalsAdmin() {
  const admin = useRentalsAdmin();
  const coursesAdmin = useCoursesAdmin();
  const { services } = useContext(BackendContext);
  const [data, setData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [when, setWhen] = useState('upcoming');
  // Panels keep their target while they slide out. `target` is 'new' or an id.
  const [rentalPanel, setRentalPanel] = useState({ open: false, target: 'new', initial: undefined });
  const [payPanel, setPayPanel] = useState({ open: false, target: null });
  // What is being cancelled: a rental, a repeating rental (from a date) or one date of it.
  const [cancelPanel, setCancelPanel] = useState({ open: false, target: null });
  const [message, setMessage] = useState(null);

  const catalog = services?.catalog;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const results = await Promise.all([
      catalog.loadCatalog(), admin.listRenters(), admin.listRates(),
      admin.listRentals(), admin.listRecurringRentals(), admin.listRecurringCancellations(),
      admin.listRentPayments(), coursesAdmin.listCancellations(),
    ]);
    if (results.every((result) => result.ok)) {
      const [
        rows,
        renters,
        rates,
        rentals,
        recurringRentals,
        cancellations,
        payments,
        classCancellations,
      ] = results.map((result) => result.data);
      setData({
        rows: withClassCancellations(rows, classCancellations),
        renters,
        rates,
        rentals,
        recurringRentals,
        cancellations,
        payments,
      });
    } else {
      setLoadFailed(true);
    }
  }, [catalog, admin, coursesAdmin]);

  useEffect(() => {
    if (catalog && admin && coursesAdmin) load();
  }, [catalog, admin, coursesAdmin, load]);

  if (!admin || !catalog || !coursesAdmin) return null;
  if (loadFailed || !data) {
    return (
      <AdminPage title={copy.RENTALS_TITLE}>
        {loadFailed ? (
          <div>
            <p role="alert">{copy.RENTALS_LOAD_ERROR}</p>
            <Button onClick={load}>{copy.RETRY}</Button>
          </div>
        ) : <p>{copy.LOADING}</p>}
      </AdminPage>
    );
  }

  const {
    rows, renters, rates, rentals, recurringRentals, cancellations, payments,
  } = data;
  const today = todayInLima(new Date());
  const writeThenLoad = async (call) => {
    const result = await call();
    if (result.ok) await load();
    return result;
  };
  // A write without a panel of its own: its refusal is said above the lists.
  const act = async (call) => {
    const result = await writeThenLoad(call);
    setMessage(result.ok ? null : copy.errorMessage(result.code, copy.RENTAL_ERRORS));
  };

  const editingRental = rentals.find((rental) => rental.id === rentalPanel.target);
  const editingRecurring = recurringRentals.find((rental) => rental.id === rentalPanel.target);
  const openRental = (target, initial) => {
    setMessage(null);
    setRentalPanel({ open: true, target, initial });
  };
  const closeRental = () => setRentalPanel((previous) => ({ ...previous, open: false }));
  const saveWith = (create, update) => async (fields) => {
    const result = await writeThenLoad(() => (
      editingRental ?? editingRecurring ? update(fields) : create(fields)
    ));
    if (result.ok) closeRental();
    return result;
  };
  const saveRental = saveWith(
    (fields) => admin.createRental(fields),
    (fields) => admin.updateRental(editingRental.id, fields),
  );
  const saveRecurring = saveWith(
    (fields) => admin.createRecurringRental(fields),
    (fields) => admin.updateRecurringRental(editingRecurring.id, fields),
  );
  const nameOf = (rental) => rental.renterName ?? formatDateOnly(rental.date);
  const recurringName = (recurring) => copy.repeatingName(recurring.renterName ?? '');

  const removeRental = async (rental) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDeleteRental(formatDateOnly(rental.date)))) return;
    await act(() => admin.removeRental(rental.id));
  };
  const removeRecurring = async (recurring) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDeleteRepeating(recurringName(recurring)))) return;
    await act(() => admin.removeRecurringRental(recurring.id));
  };

  const cancelTarget = cancelPanel.target;
  const confirmCancel = async ({ reason, from }) => {
    const call = {
      rental: () => admin.cancelRental(cancelTarget.id, reason),
      recurring: () => admin.cancelRecurringRental(cancelTarget.id, { from, reason }),
      date: () => admin.cancelRecurringDate({
        recurringRentalId: cancelTarget.id, date: cancelTarget.date, reason,
      }),
    }[cancelTarget.kind];
    const result = await writeThenLoad(call);
    if (result.ok) setCancelPanel((previous) => ({ ...previous, open: false }));
    return result;
  };
  const openCancel = (target) => {
    setMessage(null);
    setCancelPanel({ open: true, target });
  };

  // What the payments panel shows: a rental, or a month of a repeating rental.
  const payTarget = payPanel.target;
  let pay = null;
  if (payTarget?.kind === 'rental') {
    const rental = rentals.find((candidate) => candidate.id === payTarget.id);
    if (rental) {
      pay = {
        name: nameOf(rental),
        rentCents: toCents(rental.rent),
        payments: payments.filter((payment) => payment.rentalId === rental.id),
        target: { rentalId: rental.id },
      };
    }
  } else if (payTarget?.kind === 'recurring') {
    pay = {
      name: payTarget.name,
      rentCents: payTarget.rentCents,
      payments: payments.filter(
        (payment) => payment.recurringRentalId === payTarget.recurringId
          && payment.month?.slice(0, 7) === payTarget.month,
      ),
      target: { recurringRentalId: payTarget.recurringId, month: `${payTarget.month}-01` },
    };
  }
  const closePay = () => setPayPanel((previous) => ({ ...previous, open: false }));

  const shown = rentals
    .filter((rental) => (when === 'upcoming' ? rental.date >= today : rental.date < today))
    .sort((a, b) => (when === 'upcoming' ? 1 : -1) * (a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt)));

  const columns = [
    { key: 'date', header: copy.DATE_HEADER, render: (rental) => formatDateOnly(rental.date) },
    { key: 'hours', header: copy.HOURS_HEADER, render: (rental) => copy.timeRange(rental.startsAt, rental.endsAt) },
    { key: 'renterName', header: copy.RENTER_HEADER },
    {
      key: 'rent', header: copy.RENT_HEADER, align: 'end', render: (rental) => copy.formatPrice(rental.rent),
    },
    {
      key: 'status',
      header: copy.STATUS_HEADER,
      render: (rental) => {
        if (rental.cancelledAt) return copy.cancelledStatus(rental.cancelReason);
        const { remainingCents, status } = paymentStatus({
          rentCents: toCents(rental.rent),
          payments: payments.filter((payment) => payment.rentalId === rental.id),
        });
        return status === 'paid' ? copy.PAID : copy.pendingStatus(money(remainingCents));
      },
    },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (rental) => {
        const name = nameOf(rental);
        return (
          <RowActions>
            <Button size="sm" aria-label={`${copy.PAYMENTS} ${name}`} onClick={() => setPayPanel({ open: true, target: { kind: 'rental', id: rental.id } })}>{copy.PAYMENTS}</Button>
            {rental.cancelledAt ? (
              <Button size="sm" aria-label={`${copy.RESTORE} ${name}`} onClick={() => act(() => admin.restoreRental(rental.id))}>{copy.RESTORE}</Button>
            ) : (
              <>
                <Button size="sm" aria-label={`${copy.EDIT} ${name}`} onClick={() => openRental(rental.id)}>{copy.EDIT}</Button>
                <Button size="sm" aria-label={`${copy.CANCEL_RENTAL} ${name}`} onClick={() => openCancel({ kind: 'rental', id: rental.id })}>{copy.CANCEL_RENTAL}</Button>
              </>
            )}
            <Button size="sm" variant="danger" aria-label={`${copy.DELETE} ${name}`} onClick={() => removeRental(rental)}>{copy.DELETE}</Button>
          </RowActions>
        );
      },
    },
  ];

  const editedName = editingRecurring
    ? recurringName(editingRecurring)
    : editingRental && nameOf(editingRental);

  return (
    <AdminPage
      title={copy.RENTALS_TITLE}
      actions={<Button variant="primary" onClick={() => openRental('new')}>{copy.NEW_RENTAL}</Button>}
    >
      <RoomAgenda
        rows={rows}
        rentals={rentals}
        recurringRentals={recurringRentals}
        cancellations={cancellations}
        today={today}
        onRent={(gap) => openRental('new', gap)}
      />
      <SegmentedControl legend={copy.WHEN_LEGEND} options={WHEN} value={when} onChange={setWhen} />
      {message && <p className="text-md" role="alert">{message}</p>}
      <DataTable
        caption={copy.RENTALS_CAPTION}
        columns={columns}
        rows={shown}
        rowKey={(rental) => rental.id}
        emptyMessage={copy.NO_RENTALS}
      />
      <RecurringRentals
        recurringRentals={recurringRentals}
        cancellations={cancellations}
        rates={rates}
        payments={payments}
        today={today}
        onPay={({
          recurringId, month, name, rentCents,
        }) => setPayPanel({
          open: true,
          target: {
            kind: 'recurring', recurringId, month, name, rentCents,
          },
        })}
        onEdit={(recurring) => openRental(recurring.id)}
        onCancelDate={(recurring, date) => openCancel({ kind: 'date', id: recurring.id, date })}
        onRestoreDate={(cancellation) => act(() => admin.restoreRecurringDate(cancellation.id))}
        onCancelRental={(recurring) => openCancel({ kind: 'recurring', id: recurring.id })}
        onRestore={(recurring) => act(() => admin.restoreRecurringRental(recurring.id))}
        onRemove={removeRecurring}
      />
      <RatesCard
        rates={rates}
        rooms={rows.rooms}
        onSave={(rate, fields) => writeThenLoad(() => (
          rate ? admin.updateRate(rate.id, fields) : admin.createRate(fields)
        ))}
        onRemove={(rate) => writeThenLoad(() => admin.removeRate(rate.id))}
      />
      <SlideOver
        open={rentalPanel.open}
        title={editedName ? `${copy.EDIT} ${editedName}` : copy.NEW_RENTAL}
        onClose={closeRental}
      >
        <RentalForm
          // A new form for each rental, so no value of the previous one stays.
          key={`${rentalPanel.target}|${rentalPanel.initial?.date}|${rentalPanel.initial?.startsAt}|${rentalPanel.initial?.endsAt}`}
          rental={editingRental}
          recurring={editingRecurring}
          initial={rentalPanel.initial}
          rows={rows}
          renters={renters}
          rates={rates}
          rentals={rentals}
          recurringRentals={recurringRentals}
          cancellations={cancellations}
          today={today}
          onSave={saveRental}
          onSaveRecurring={saveRecurring}
          onCancelClass={(cancel) => writeThenLoad(() => coursesAdmin.cancelClassDate(cancel))}
          onCancel={closeRental}
        />
      </SlideOver>
      <SlideOver open={payPanel.open} title={copy.paymentsTitle(pay?.name ?? '')} onClose={closePay}>
        {pay && (
          <RentPayments
            rentCents={pay.rentCents}
            payments={pay.payments}
            today={today}
            onAdd={(fields) => writeThenLoad(
              () => admin.addRentPayment({ ...pay.target, ...fields }),
            )}
            onRemove={(id) => writeThenLoad(() => admin.removeRentPayment(id))}
          />
        )}
      </SlideOver>
      <SlideOver
        open={cancelPanel.open}
        title={cancelTarget?.kind === 'date' ? copy.CANCEL_DATE : copy.CANCEL_RENTAL}
        onClose={() => setCancelPanel((previous) => ({ ...previous, open: false }))}
      >
        {cancelTarget && (
          <CancelForm
            key={`${cancelTarget.kind}|${cancelTarget.id}|${cancelTarget.date}`}
            from={cancelTarget.kind === 'recurring' ? today : undefined}
            onConfirm={confirmCancel}
            onClose={() => setCancelPanel((previous) => ({ ...previous, open: false }))}
          />
        )}
      </SlideOver>
    </AdminPage>
  );
}
