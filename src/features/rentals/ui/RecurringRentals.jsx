/**
 * The rentals that repeat (S10, S11, A4): for each, who rents, its days and
 * hours, its period and public text, its months from its start to the end of
 * next month (the month's rent, what was paid, the status and "Pagos", so an
 * advance can be recorded) and its dates of the next eight weeks, each of which
 * can be cancelled with an optional reason and restored. The rental itself can
 * be edited, cancelled from a date, restored and deleted.
 */
import PropTypes from 'prop-types';

import {
  Button, Card, DataTable, RowActions,
} from '../../../components';
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import { addDays } from '../../../shared/limaCalendar';
import paymentStatus from '../domain/payments';
import { occurrencesOf, recurringMonthRentCents, recurringMonthRows } from '../domain/recurrence';
import { money } from './RentPayments';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

const UPCOMING_DAYS = 56;

// The last day of the month after today's, so a month can be paid in advance.
function endOfNextMonth(today) {
  const [year, month] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
}

export default function RecurringRentals({
  recurringRentals, cancellations, rates, payments, today,
  onPay, onEdit, onCancelDate, onRestoreDate, onCancelRental, onRestore, onRemove,
}) {
  const until = endOfNextMonth(today);
  const upcomingDates = Array.from(
    { length: UPCOMING_DAYS },
    (_, offset) => addDays(today, offset),
  );

  const monthsOf = (recurring, name, own) => {
    const rows = recurringMonthRows(recurring, own, { until }).map((row) => {
      const rentCents = recurringMonthRentCents(
        recurring,
        row,
        rates.filter((rate) => rate.roomId === recurring.roomId),
      );
      const monthPayments = payments.filter(
        (payment) => payment.recurringRentalId === recurring.id
          && payment.month?.slice(0, 7) === row.month,
      );
      return { ...row, rentCents, ...paymentStatus({ rentCents, payments: monthPayments }) };
    });
    const columns = [
      { key: 'month', header: copy.MONTH_HEADER, render: (row) => copy.monthLabel(row.month) },
      { key: 'dates', header: copy.DATES_HEADER, render: (row) => row.classCount },
      {
        key: 'rent', header: copy.RENT_HEADER, align: 'end', render: (row) => money(row.rentCents),
      },
      {
        key: 'paid', header: copy.SUMMARY_PAID, align: 'end', render: (row) => money(row.paidCents),
      },
      {
        key: 'status',
        header: copy.STATUS_HEADER,
        render: (row) => (row.status === 'paid' ? copy.PAID : copy.pendingStatus(money(row.remainingCents))),
      },
      {
        key: 'actions',
        header: copy.ACTIONS_HEADER,
        align: 'end',
        render: (row) => {
          const label = `${name} ${copy.monthLabel(row.month)}`;
          return (
            <RowActions>
              <Button
                size="sm"
                aria-label={`${copy.PAYMENTS} ${label}`}
                onClick={() => onPay({
                  recurringId: recurring.id,
                  month: row.month,
                  name: label,
                  rentCents: row.rentCents,
                })}
              >
                {copy.PAYMENTS}
              </Button>
            </RowActions>
          );
        },
      },
    ];
    return (
      <DataTable
        caption={copy.monthsCaption(name)}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.month}
        emptyMessage={copy.NO_PAYMENTS}
      />
    );
  };

  const datesOf = (recurring, name, own) => {
    const rows = occurrencesOf([recurring], [], upcomingDates)
      .map((item) => ({ ...item, cancellation: own.find((c) => c.date === item.date) ?? null }));
    const columns = [
      { key: 'date', header: copy.DATE_HEADER, render: (row) => formatDateOnly(row.date) },
      { key: 'hours', header: copy.HOURS_HEADER, render: (row) => copy.timeRange(row.startsAt, row.endsAt) },
      {
        key: 'status',
        header: copy.STATUS_HEADER,
        render: (row) => (row.cancellation ? copy.cancelledStatus(row.cancellation.reason) : ''),
      },
      {
        key: 'actions',
        header: copy.ACTIONS_HEADER,
        align: 'end',
        render: (row) => {
          const date = formatDateOnly(row.date);
          return (
            <RowActions>
              {row.cancellation ? (
                <Button size="sm" aria-label={copy.restoreDateLabel(date)} onClick={() => onRestoreDate(row.cancellation)}>{copy.RESTORE}</Button>
              ) : (
                <Button size="sm" aria-label={copy.cancelDateLabel(date)} onClick={() => onCancelDate(recurring, row.date)}>{copy.CANCEL_DATE}</Button>
              )}
            </RowActions>
          );
        },
      },
    ];
    return (
      <DataTable
        caption={copy.upcomingCaption(name)}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.date}
        emptyMessage={copy.NO_UPCOMING}
      />
    );
  };

  const articleOf = (recurring) => {
    const name = copy.repeatingName(recurring.renterName ?? '');
    const own = cancellations.filter((c) => c.recurringRentalId === recurring.id);
    const dayNames = days
      .filter((day) => recurring.weekdays.includes(day.weekday))
      .map((day) => day.name)
      .join(', ');
    return (
      <article key={recurring.id} className="rentals-section" aria-labelledby={`rec-${recurring.id}`}>
        <h4 className="text-md rentals-section__title" id={`rec-${recurring.id}`}>{name}</h4>
        <p className="text-md">{`${dayNames} · ${copy.timeRange(recurring.startsAt, recurring.endsAt)}`}</p>
        <p className="text-md">
          {copy.period(
            formatDateOnly(recurring.startsOn),
            recurring.endsOn && formatDateOnly(recurring.endsOn),
          )}
        </p>
        <p className="text-md">{recurring.publicTitle ?? copy.PUBLIC_DEFAULT}</p>
        {recurring.cancelledFrom && (
          <p className="text-md" role="status">
            {copy.cancelledSince(formatDateOnly(recurring.cancelledFrom), recurring.cancelReason)}
          </p>
        )}
        <RowActions>
          <Button size="sm" aria-label={`${copy.EDIT} ${name}`} onClick={() => onEdit(recurring)}>{copy.EDIT}</Button>
          {recurring.cancelledFrom ? (
            <Button size="sm" aria-label={`${copy.RESTORE} ${name}`} onClick={() => onRestore(recurring)}>{copy.RESTORE}</Button>
          ) : (
            <Button size="sm" aria-label={`${copy.CANCEL_RENTAL} ${name}`} onClick={() => onCancelRental(recurring)}>{copy.CANCEL_RENTAL}</Button>
          )}
          <Button size="sm" variant="danger" aria-label={`${copy.DELETE} ${name}`} onClick={() => onRemove(recurring)}>{copy.DELETE}</Button>
        </RowActions>
        {monthsOf(recurring, name, own)}
        {datesOf(recurring, name, own)}
      </article>
    );
  };

  return (
    <Card title={copy.REPEATING_TITLE}>
      {recurringRentals.length === 0
        ? <p className="text-md">{copy.NO_REPEATING}</p>
        : recurringRentals.map(articleOf)}
    </Card>
  );
}

RecurringRentals.propTypes = {
  recurringRentals: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    roomId: PropTypes.string,
    renterName: PropTypes.string,
    weekdays: PropTypes.arrayOf(PropTypes.number).isRequired,
    startsAt: PropTypes.string.isRequired,
    endsAt: PropTypes.string.isRequired,
    startsOn: PropTypes.string.isRequired,
    endsOn: PropTypes.string,
    publicTitle: PropTypes.string,
    cancelledFrom: PropTypes.string,
    cancelReason: PropTypes.string,
  })).isRequired,
  cancellations: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  rates: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  payments: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  today: PropTypes.string.isRequired,
  onPay: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onCancelDate: PropTypes.func.isRequired,
  onRestoreDate: PropTypes.func.isRequired,
  onCancelRental: PropTypes.func.isRequired,
  onRestore: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};
