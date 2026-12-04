/**
 * Course cycles and the classes inside them (odd/tasks/business-model-d1-base
 * S4, S5, S7).
 *
 * A cycle is an explicit date range stored in `course_cycles`. These
 * functions only propose and read cycles; the admin can still move a cycle's
 * start earlier (S4), so nothing here assumes a cycle starts on the 1st.
 * A class count is never stored (S5): it is the length of `cycleSessions`.
 *
 * Dates are ISO strings ('YYYY-MM-DD') on the Lima calendar, the same
 * convention as src/shared/limaCalendar.js.
 */
import { addDays, weekdayOf } from '../../../shared/limaCalendar';

/** The last day of the calendar month an ISO date falls in. */
export function endOfMonth(isoDate) {
  const [year, month] = isoDate.split('-').map(Number);
  // Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/**
 * The first cycle of a course: from its start date to the end of that month.
 *
 * @param {string} courseStartsOn
 * @returns {{ startsOn: string, endsOn: string }}
 */
export function firstCycle(courseStartsOn) {
  return { startsOn: courseStartsOn, endsOn: endOfMonth(courseStartsOn) };
}

/**
 * The calendar month after a cycle: what the admin screen proposes next.
 *
 * @param {{ endsOn: string }} cycle
 * @returns {{ startsOn: string, endsOn: string }}
 */
export function nextCycle(cycle) {
  const startsOn = addDays(cycle.endsOn, 1);
  return { startsOn, endsOn: endOfMonth(startsOn) };
}

/**
 * Every class of a course inside a cycle, in date and time order. A day on
 * the holiday list has no class (S7), and nothing is counted after the
 * course's own end date.
 *
 * @param {{
 *   cycle: { startsOn: string, endsOn: string },
 *   slots: Array<{ weekday: number, startsAt: string, endsAt: string }>,
 *   holidays?: Array<{ day: string }>,
 *   courseEndsOn?: string | null,
 * }} input
 * @returns {Array<{ date: string, startsAt: string, endsAt: string }>}
 */
export function cycleSessions({
  cycle, slots, holidays = [], courseEndsOn = null,
}) {
  const holidayDays = new Set(holidays.map((holiday) => holiday.day));
  const lastDay = courseEndsOn && courseEndsOn < cycle.endsOn ? courseEndsOn : cycle.endsOn;
  const ordered = [...slots].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const dates = [];
  for (let date = cycle.startsOn; date <= lastDay; date = addDays(date, 1)) dates.push(date);
  return dates
    .filter((date) => !holidayDays.has(date))
    .flatMap((date) => ordered
      .filter((slot) => slot.weekday === weekdayOf(date))
      .map((slot) => ({ date, startsAt: slot.startsAt, endsAt: slot.endsAt })));
}

/**
 * The holidays that fall inside a cycle, for the warning the admin sees when
 * creating it (S7).
 *
 * @param {{ startsOn: string, endsOn: string }} cycle
 * @param {Array<{ day: string, name: string }>} holidays
 * @returns {Array<{ day: string, name: string }>}
 */
export function holidaysInCycle(cycle, holidays) {
  return holidays
    .filter((holiday) => holiday.day >= cycle.startsOn && holiday.day <= cycle.endsOn)
    .sort((a, b) => a.day.localeCompare(b.day));
}
