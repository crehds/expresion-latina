/**
 * Maps catalog rows to the events of a visible calendar range (S4, S7, S14).
 * Each date takes the weekly slots of the course's cycle covering it
 * (odd/tasks/course-cycles D2), and a holiday has none (S7). Dates are ISO
 * strings on the Lima calendar; the calendar speaks local `Date` objects, so
 * conversion uses local getters only: `toISOString` would shift the day in Lima.
 */
import { addDays, isIsoDate, weekdayOf } from '../../../shared/limaCalendar';
import { cycleOn } from './monthRows';

const pad = (n) => String(n).padStart(2, '0');

/** The local ISO date of a Date. */
const isoOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** A local Date from an ISO date and 'HH:MM' (a trailing ':SS' is ignored). */
export function toLocalDate(isoDate, time = '00:00') {
  const [year, month, day] = isoDate.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

/** The ISO date and 'HH:MM' that a local Date shows. */
export function fromLocalDate(date) {
  return { date: isoOf(date), time: `${pad(date.getHours())}:${pad(date.getMinutes())}` };
}

/** "Salsa · Básico", or "Salsa" when the course has no level. */
export function courseName(course, genreNames) {
  const genre = genreNames.get(course.genreId) ?? course.genreId;
  return course.level ? `${genre} · ${course.level}` : genre;
}

/** The ISO dates of a range whose end is exclusive. */
function datesOf({ start, end }) {
  const first = isoOf(start);
  const last = isoOf(new Date(end.getTime() - 1));
  const dates = [];
  for (let day = first; isIsoDate(day) && day <= last; day = addDays(day, 1)) dates.push(day);
  return dates;
}

/**
 * The class occurrences of `courses` (`{ id, name, cycles }`, each cycle
 * `{ startsOn, endsOn, slots }`) in `range`, as events
 * `{ id, courseId, title, start, end }`.
 */
export function courseEvents(courses, holidays, range) {
  const closed = new Set(holidays.map((h) => h.day));
  const dates = datesOf(range).filter((day) => !closed.has(day));
  return courses.flatMap((course) => dates
    .flatMap((day) => (cycleOn(course.cycles, day)?.slots ?? [])
      .filter((slot) => slot.weekday === weekdayOf(day))
      .map((slot) => ({
        id: `${course.id}@${day}`,
        courseId: course.id,
        title: course.name,
        start: toLocalDate(day, slot.startsAt.slice(0, 5)),
        end: toLocalDate(day, slot.endsAt.slice(0, 5)),
      }))));
}

/** The holidays inside `range` as all-day background events. */
export function holidayEvents(holidays, range) {
  const shown = new Set(datesOf(range));
  return holidays.filter((h) => shown.has(h.day)).map((h) => ({
    id: `holiday-${h.day}`,
    title: h.name,
    start: toLocalDate(h.day),
    end: toLocalDate(addDays(h.day, 1)),
  }));
}
