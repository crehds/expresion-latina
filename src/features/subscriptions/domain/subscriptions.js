/**
 * Subscriptions, pure rules (odd/tasks/business-model-d3-people S4, S7, S8). The database decides
 * the same rules; these show them. A cycle's classes come from `cycleSessions` (catalog), which
 * already leaves holidays out: "No cuenta, el feriado no se dicta".
 *
 * Shapes: cycle `{ startsOn, endsOn }`; slot `{ weekday, startsAt, endsAt }`; holiday
 * `{ day, name }`; class `{ date, startsAt, endsAt }`;
 * a course's cycle `{ startsOn, endsOn, slots }`.
 */
import { limaInstant, weekdayOf } from '../../../shared/limaCalendar';
import { cycleSessions } from '../../catalog/domain/cycles';
import { cycleMonth } from '../../catalog/domain/monthRows';
import paymentStatus from '../../rentals/domain/payments';
import { toCents } from '../../rentals/domain/rent';

/** The holidays that fell on a day the course meets, for the screens to say in words. */
export function holidaysOnClassDays({ cycle, slots, holidays }) {
  const weekdays = new Set(slots.map((slot) => slot.weekday));
  return holidays
    .filter((h) => h.day >= cycle.startsOn && h.day <= cycle.endsOn)
    .filter((h) => weekdays.has(weekdayOf(h.day)))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * The classes a plan covers. `plan` is `{ kind: 'full' }` or
 * `{ kind: 'partial', from: 'YYYY-MM-DD', count }`. Returns `{ ok: true, classes }` or
 * `{ ok: false, reason }` with reason 'too_few', 'not_a_class' or 'too_many'.
 *
 * `skip` `[{ date, startsAt }]` are the cancelled classes this plan has no agreement for (S6 D1): a
 * partial plan walks from its first class and passes over each one while the cycle has room left
 * (the classes after `from` less `count`), so it ends later. A full plan never shifts.
 */
export function planClasses({ classes, plan, skip = [] }) {
  if (plan.kind === 'full') return { ok: true, classes };
  if (!Number.isInteger(plan.count) || plan.count < 1) return { ok: false, reason: 'too_few' };
  const first = classes.findIndex((c) => c.date === plan.from);
  if (first < 0) return { ok: false, reason: 'not_a_class' };
  if (first + plan.count > classes.length) return { ok: false, reason: 'too_many' };
  const skipped = new Set(skip.map((c) => `${c.date} ${c.startsAt}`));
  let room = classes.length - first - plan.count;
  const taken = [];
  for (let i = first; taken.length < plan.count; i += 1) {
    if (room > 0 && skipped.has(`${classes[i].date} ${classes[i].startsAt}`)) room -= 1;
    else taken.push(classes[i]);
  }
  return { ok: true, classes: taken };
}

/** Started once its first class's start time has passed (Lima time); no classes: not started. */
export function cycleStarted({ classes, now }) {
  return classes.length > 0 && limaInstant(classes[0].date, classes[0].startsAt) <= now;
}

// As the database offers it: closed (it has an end), with classes, and not started.
const offerable = (cycle, holidays, now) => {
  if (!cycle.endsOn) return false;
  const classes = cycleSessions({ cycle, slots: cycle.slots, holidays });
  return classes.length > 0 && !cycleStarted({ classes, now });
};

const byStart = (a, b) => a.startsOn.localeCompare(b.startsOn);

/** The course's cycle the web offers: the earliest offerable one, or null. */
export function offeredCycle({ cycles, holidays, now }) {
  return [...cycles].sort(byStart).find((cycle) => offerable(cycle, holidays, now)) ?? null;
}

/**
 * The first month in which every course of a package has an offerable cycle counting in it, with
 * each course's earliest such cycle. A cycle counts in the catalog's month (`cycleMonth`): a first
 * stretch shorter than 7 days counts with the next month. `courses` are `{ cycles, holidays }`.
 * Returns `{ month: 'YYYY-MM', cycles }` or null.
 */
export function offeredPackageMonth({ courses, now }) {
  const months = new Set(courses.flatMap((c) => c.cycles.map(cycleMonth)));
  return [...months].sort()
    .map((month) => ({
      month,
      cycles: courses.map((c) => [...c.cycles].sort(byStart)
        .find((cy) => cycleMonth(cy) === month && offerable(cy, c.holidays, now))),
    }))
    .find(({ cycles }) => cycles.every(Boolean)) ?? null;
}

/**
 * The state a subscription shows: as stored, except a pending one whose stored `expiresAt` (an ISO
 * instant, fixed by the database when its plans were made) has passed ('expired', "Vencida").
 */
export function subscriptionState({ status, expiresAt, now }) {
  const over = expiresAt ? new Date(expiresAt) <= now : false;
  return status === 'pending' && over ? 'expired' : status;
}

/**
 * Paid so far, owed and the extra of an overpayment, in cents (delivery 2's `paymentStatus`).
 * `amount` in soles, or null when not agreed.
 */
export function paymentTotals({ amount, payments }) {
  return paymentStatus({ rentCents: amount === null ? null : toCents(amount), payments });
}
