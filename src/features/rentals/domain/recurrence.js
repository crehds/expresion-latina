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

/**
 * `{ month: 'YYYY-MM', dates, classCount }` from the month it starts to the
 * month of the earlier of its last day and `until`; cancelled dates are left
 * out of `dates`. A month with no occurrence still has its row.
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
  return [...months].map(([month, dates]) => ({ month, dates, classCount: dates.length }));
}

/**
 * Rent of one month row, in cents: the agreed monthly rent, else hours x rate of its dates.
 * A month with no dates left owes nothing, whatever was agreed.
 */
export function recurringMonthRentCents(recurring, row, rates) {
  if (row.dates.length === 0) return 0;
  const block = { startsAt: minute(recurring.startsAt), endsAt: minute(recurring.endsAt) };
  return monthRentCents(
    { monthlyRent: recurring.monthlyRent, classes: row.dates.map(() => block) },
    rates,
  );
}
