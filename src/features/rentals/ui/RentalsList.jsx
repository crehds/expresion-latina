/**
 * Lista, a rentals page (odd/tasks/admin-shell-rentals-ux S4): the upcoming and
 * past one-off rentals with their payment status (a cancelled one shows
 * "Cancelado" and owes nothing) and their actions, and under them the rentals
 * that repeat with their months and dates.
 */
import { useState } from 'react';

import {
  AdminPage, Button, DataTable, RowActions, SegmentedControl,
} from '../../../components';
import { formatDateOnly } from '../../../shared/dateOnly';
import paymentStatus from '../domain/payments';
import { toCents } from '../domain/rent';
import RecurringRentals from './RecurringRentals';
import { money } from './RentPayments';
import { nameOf, recurringName, useRentalsWorkspace } from './RentalsWorkspace';
import * as copy from './rentalsAdminCopy';

const WHEN = [{ value: 'upcoming', label: copy.UPCOMING }, { value: 'past', label: copy.PAST }];

export default function RentalsList() {
  const {
    data, today, loadFailed, retry, act, message, admin, openRental, openPayments, openCancel,
  } = useRentalsWorkspace();
  const [when, setWhen] = useState('upcoming');

  if (!data) {
    return (
      <AdminPage title={copy.LIST_TITLE}>
        {loadFailed ? (
          <div>
            <p role="alert">{copy.RENTALS_LOAD_ERROR}</p>
            <Button onClick={retry}>{copy.RETRY}</Button>
          </div>
        ) : <p>{copy.LOADING}</p>}
      </AdminPage>
    );
  }

  const {
    rates, rentals, recurringRentals, cancellations, payments,
  } = data;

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
            <Button size="sm" aria-label={`${copy.PAYMENTS} ${name}`} onClick={() => openPayments({ kind: 'rental', id: rental.id })}>{copy.PAYMENTS}</Button>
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

  return (
    <AdminPage
      title={copy.LIST_TITLE}
      actions={<Button variant="primary" onClick={() => openRental('new')}>{copy.NEW_RENTAL}</Button>}
    >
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
        }) => openPayments({
          kind: 'recurring', recurringId, month, name, rentCents,
        })}
        onEdit={(recurring) => openRental(recurring.id)}
        onCancelDate={(recurring, date) => openCancel({ kind: 'date', id: recurring.id, date })}
        onRestoreDate={(cancellation) => act(() => admin.restoreRecurringDate(cancellation.id))}
        onCancelRental={(recurring) => openCancel({ kind: 'recurring', id: recurring.id })}
        onRestore={(recurring) => act(() => admin.restoreRecurringRental(recurring.id))}
        onRemove={removeRecurring}
      />
    </AdminPage>
  );
}
