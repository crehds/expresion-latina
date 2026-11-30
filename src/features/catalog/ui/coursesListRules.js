/**
 * Pure rules of the courses list (odd/tasks/admin-polish S10): the status of a
 * course, the groups it falls into and the search. Dates are Lima ISO strings.
 */
import { cycleOn } from '../domain/monthRows';
import { NO_SCHEDULE, NO_TEACHER } from './coursesAdminCopy';
import { summaryCycle } from './CoursesAdminData';

export const STATUSES = ['current', 'upcoming', 'ended'];

/**
 * vigente: a cycle covers today; próximo: none does and one starts later, or the
 * course has no cycles yet (it is still being set up); terminado: all ended.
 */
export function courseStatus(cycles, today) {
  if (cycles.length === 0) return 'upcoming';
  if (cycleOn(cycles, today)) return 'current';
  return cycles.some((cycle) => cycle.startsOn > today) ? 'upcoming' : 'ended';
}

const fold = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Genre, teacher, level and note, ignoring case and accents. */
export function matchesQuery(course, { genreName, teacherName }, query) {
  const needle = fold(query.trim());
  if (!needle) return true;
  return [genreName, teacherName, course.level, course.note]
    .some((text) => text && fold(text).includes(needle));
}

// Monday first, Sunday last, as the academy week reads.
const weekOrder = (weekday) => (weekday + 6) % 7;

/**
 * Groups `courses` by 'genre' | 'teacher' | 'day'. `context` has `genreNames`
 * and `teacherNames` (Maps by id), `days` (`{ weekday, name }`) and `today`.
 * Returns `[{ key, label, courses }]` in reading order; "no value" groups go last.
 * A course appears under each weekday of its summary cycle.
 */
export function groupCourses(courses, by, {
  genreNames, teacherNames, days, today,
}) {
  const groups = new Map();
  const add = (key, label, order, course) => {
    if (!groups.has(key)) {
      groups.set(key, {
        key, label, order, courses: [],
      });
    }
    groups.get(key).courses.push(course);
  };
  courses.forEach((course) => {
    if (by === 'genre') {
      const label = genreNames.get(course.genreId) ?? course.genreId;
      add(label, label, [0, label], course);
    } else if (by === 'teacher') {
      const label = teacherNames.get(course.teacherId);
      add(label ?? NO_TEACHER, label ?? NO_TEACHER, [label ? 0 : 1, label ?? ''], course);
    } else {
      const slots = summaryCycle(course.cycles, today)?.slots ?? [];
      const weekdays = [...new Set(slots.map((slot) => slot.weekday))];
      if (weekdays.length === 0) add(NO_SCHEDULE, NO_SCHEDULE, [1, ''], course);
      weekdays.forEach((weekday) => add(
        `d${weekday}`,
        days.find((day) => day.weekday === weekday)?.name ?? '',
        [0, weekOrder(weekday)],
        course,
      ));
    }
  });
  return [...groups.values()]
    .sort((a, b) => a.order[0] - b.order[0]
      || (typeof a.order[1] === 'number' ? a.order[1] - b.order[1] : a.order[1].localeCompare(b.order[1])))
    .map(({ key, label, courses: items }) => ({ key, label, courses: items }));
}
