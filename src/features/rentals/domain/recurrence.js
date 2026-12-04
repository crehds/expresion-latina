/**
 * A rental that repeats (odd/tasks/business-model-d2-rentals S11, L33): the
 * dated items it occurs as, and the months it is paid by. Pure; dates are ISO
 * Lima dates, weekdays 0 = Sunday, times 'HH:MM' (or the database's 'HH:MM:SS').
 */
import { addDays, weekdayOf } from '../../../shared/limaCalendar';
import { monthRentCents } from './rent';

const minute = (time) => time.slice(0, 5);

// The last day it occurs: the earlier of its end and the day before a cancellation (null = none).
function lastDayOf({ endsOn, cancelledFrom }) {
  const before = cancelledFrom ? addDays(cancelledFrom, -1) : null;
  if (endsOn && before) return endsOn < before ? endsOn : before;
  return endsOn ?? before;
}

const occursOn = (recurring, lastOn, cancelled, date) => date >= recurring.startsOn
  && (lastOn === null || date <= lastOn)
  && recurring.weekdays.includes(weekdayOf(date))
  && !cancelled.has(`${recurring.id}|${date}`);

const cancelledSet = (cancellations) => new Set(
  cancellations.map((c) => `${c.recurringRentalId}|${c.date}`),
);

/**
 * Items shaped like a rental, one per date a repeating rental occurs on, so
 * occupancy, the agenda and the clash check take them next to one-off rentals.
 */
export function occurrencesOf(recurringRentals, cancellations, dates) {
  const cancelled = cancelledSet(cancellations);
  return dates.flatMap((date) => recurringRentals
    .filter((recurring) => occursOn(recurring, lastDayOf(recurring), cancelled, date))
    .map((recurring) => ({
      id: `${recurring.id}:${date}`,
      recurringId: recurring.id,
      roomId: recurring.roomId,
      date,
      startsAt: minute(recurring.startsAt),
      endsAt: minute(recurring.endsAt),
      renterId: recurring.renterId,
      renterName: recurring.renterName,
      publicTitle: recurring.publicTitle,
    })));
}

// How many dates the weekdays have in the whole calendar month, kept or not.
function weekdayDatesIn(month, weekdays) {
  let count = 0;
  for (let date = `${month}-01`; date.startsWith(month); date = addDays(date, 1)) {
    if (weekdays.includes(weekdayOf(date))) count += 1;
  }
  return count;
}

/**
 * `{ month: 'YYYY-MM', dates, classCount, monthDateCount }` from the month it starts to the
 * month of the earlier of its last day and `until`; cancelled dates are left
 * out of `dates`; `monthDateCount` is what the weekdays have in the whole month. A month with
 * no occurrence still has its row.
 */
export function recurringMonthRows(recurring, cancellations, { until }) {
  const lastOn = lastDayOf(recurring);
  const end = lastOn !== null && lastOn < until ? lastOn : until;
  const cancelled = cancelledSet(cancellations);
  const months = new Map();
  for (let date = recurring.startsOn; date <= end; date = addDays(date, 1)) {
    const month = date.slice(0, 7);
    if (!months.has(month)) months.set(month, []);
    if (occursOn(recurring, lastOn, cancelled, date)) months.get(month).push(date);
  }
  return [...months].map(([month, dates]) => ({
    month,
    dates,
    classCount: dates.length,
    monthDateCount: weekdayDatesIn(month, recurring.weekdays),
  }));
}

const isAgreed = ({ monthlyRent }) => monthlyRent !== null && monthlyRent !== undefined;

/** An agreed monthly rent is prorated in a month that keeps some, but not all, of its dates. */
export const isProrated = (recurring, row) => isAgreed(recurring)
  && row.dates.length > 0 && row.dates.length < row.monthDateCount;

/**
 * Rent of one month row, in cents: the agreed monthly rent for the share of the month's dates it
 * keeps (S2), else hours x rate of its dates. A month with no dates left owes nothing.
 */
export function recurringMonthRentCents(recurring, row, rates) {
  if (row.dates.length === 0) return 0;
  const block = { startsAt: minute(recurring.startsAt), endsAt: minute(recurring.endsAt) };
  const rent = monthRentCents(
    { monthlyRent: recurring.monthlyRent, classes: row.dates.map(() => block) },
    rates,
  );
  if (!isProrated(recurring, row)) return rent;
  return Math.round((rent * row.dates.length) / row.monthDateCount);
}
