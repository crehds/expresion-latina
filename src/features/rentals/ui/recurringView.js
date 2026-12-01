/**
 * What the screens that show a repeating rental calculate: its months with their
 * rent and payments, and its coming dates with the cancellation of each.
 */
import { formatDateOnly } from '../../../shared/dateOnly';
import { addDays } from '../../../shared/limaCalendar';
import paymentStatus from '../domain/payments';
import { repeatingName } from './rentalsAdminCopy';
import { occurrencesOf, recurringMonthRentCents, recurringMonthRows } from '../domain/recurrence';

const UPCOMING_DAYS = 56;

// The last day of the month after today's, so a month can be paid in advance.
function endOfNextMonth(today) {
  const [year, month] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
}

/**
 * `own` are the cancelled dates of `recurring`. Rows: month, dates, classCount, rentCents,
 * paidCents, remainingCents, status.
 */
export function monthRowsOf({
  recurring, own, rates, payments, today,
}) {
  return recurringMonthRows(recurring, own, { until: endOfNextMonth(today) }).map((row) => {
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
}

/** The dates of the next eight weeks, each with its cancellation (or null). */
export function upcomingDatesOf({ recurring, own, today }) {
  const dates = Array.from({ length: UPCOMING_DAYS }, (_, offset) => addDays(today, offset));
  return occurrencesOf([recurring], [], dates)
    .map((item) => ({ ...item, cancellation: own.find((c) => c.date === item.date) ?? null }));
}

/** How a rental is named on buttons and panel titles. */
export const nameOf = (rental) => rental.renterName ?? formatDateOnly(rental.date);
/** How a repeating rental is named on buttons and panel titles. */
export const recurringName = (recurring) => repeatingName(recurring.renterName ?? '');
