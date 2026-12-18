/**
 * What the screens that show a repeating rental calculate: its months with their
 * rent and payments, and its coming dates with the cancellation of each.
 */
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import { addDays } from '../../../shared/limaCalendar';
import { weekOrder } from '../../catalog/ui/coursesAdminCopy';
import paymentStatus from '../domain/payments';
import { defaultRentCents } from '../domain/rent';
import * as copy from './rentalsAdminCopy';
import {
  isProrated, occurrencesOf, recurringMonthRentCents, recurringMonthRows,
} from '../domain/recurrence';
import * as detail from './rentalDetailCopy';
import * as listCopy from './rentalsListCopy';

const UPCOMING_DAYS = 56;

// The last day of a month given as YYYY-MM.
function lastDayOfMonth(month) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}

// The last day of the month after today's, so a month can be paid in advance.
function endOfNextMonth(today) {
  const [year, month] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
}

/**
 * `own` are the cancelled dates of `recurring`. Rows: month, dates, classCount, rentCents,
 * paidCents, remainingCents, extraCents, status, and `proratedText` (null unless an agreed rent is
 * charged for part of the month, S2).
 */
export function monthRowsOf({
  recurring, own, rates, payments, today,
}) {
  const allPaidMonths = [...new Set(payments
    .filter((payment) => payment.recurringRentalId === recurring.id && payment.month)
    .map((payment) => payment.month.slice(0, 7)))];
  // A month paid in advance is listed with its dates and rent, however far ahead it is.
  const until = [endOfNextMonth(today), ...allPaidMonths.map(lastDayOfMonth)].sort().at(-1);
  const rows = recurringMonthRows(recurring, own, { until });
  // A payment for a month the rental no longer reaches (it was cancelled from an earlier date)
  // keeps its month in sight: cancelling keeps the payments, and they block deleting it.
  const listed = new Set(rows.map((row) => row.month));
  const paidMonths = allPaidMonths.filter((month) => !listed.has(month));
  const allRows = [
    ...rows,
    ...paidMonths.map((month) => ({
      month, dates: [], classCount: 0, monthDateCount: 0,
    })),
  ].sort((a, b) => a.month.localeCompare(b.month));
  return allRows.map((row) => {
    const rentCents = recurringMonthRentCents(
      recurring,
      row,
      rates.filter((rate) => rate.roomId === recurring.roomId),
    );
    const monthPayments = payments.filter(
      (payment) => payment.recurringRentalId === recurring.id
        && payment.month?.slice(0, 7) === row.month,
    );
    return {
      ...row,
      rentCents,
      proratedText: isProrated(recurring, row)
        ? detail.prorated(row.dates.length, row.monthDateCount) : null,
      ...paymentStatus({ rentCents, payments: monthPayments }),
    };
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
export const recurringName = (recurring) => copy.repeatingName(recurring.renterName ?? '');

const hhmm = (time) => time.slice(0, 5);

/** The names of a repeating rental's weekdays, in week order. */
export const dayNamesOf = (recurring) => days
  .filter((day) => recurring.weekdays.includes(day.weekday))
  .sort((a, b) => weekOrder(a.weekday) - weekOrder(b.weekday))
  .map((day) => day.name);

/** When a rental happens and what it costs: the subtitle of its payments panel. */
export function paymentsSubtitle({ rental, recurring, rates }) {
  if (rental) {
    const when = `${formatDateOnly(rental.date)}, ${copy.timeRange(hhmm(rental.startsAt), hhmm(rental.endsAt))}`;
    return copy.whenAndCost(when, copy.formatPrice(rental.rent));
  }
  const when = listCopy.repeatingWhen(
    dayNamesOf(recurring),
    hhmm(recurring.startsAt),
    hhmm(recurring.endsAt),
  );
  let cost;
  if (recurring.monthlyRent !== null && recurring.monthlyRent !== undefined) {
    cost = listCopy.agreedRent(copy.formatPrice(recurring.monthlyRent));
  } else {
    const perDate = defaultRentCents(
      { startsAt: hhmm(recurring.startsAt), endsAt: hhmm(recurring.endsAt) },
      rates.filter((rate) => rate.roomId === recurring.roomId),
    );
    cost = perDate === null ? copy.NO_PRICE : detail.perDate(copy.formatPrice(perDate / 100));
  }
  return copy.whenAndCost(when, cost);
}
