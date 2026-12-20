/**
 * What the courses screens read: the catalog (genres, teachers, rooms, holidays,
 * cycle slots) together with the courses and every cycle with its price, and
 * the course view the screens share (name, and cycles with slots as `HH:MM`).
 */
import { days } from '../../../data';
import { addDays } from '../../../shared/limaCalendar';
import { sessionsOnDates } from '../domain/academyRows';
import { courseName } from '../domain/courseEvents';
import { cycleOn } from '../domain/monthRows';

const cut = (time) => time.slice(0, 5);

/** Reads the catalog, the courses and the cycles; resolves to `{ ok, data }`. */
export async function loadCoursesData(catalog, coursesAdmin) {
  const [content, list, cycles] = await Promise.all([
    catalog.loadCatalog(), coursesAdmin.listCourses(), coursesAdmin.listCycles(),
  ]);
  return content.ok && list.ok && cycles.ok
    ? { ok: true, data: { ...content.data, courses: list.data, cycles: cycles.data } }
    : { ok: false };
}

/**
 * Every course with its `name` and its `cycles`, oldest first, each with its
 * `slots` `{ id, weekday, startsAt, endsAt }`.
 */
export function namedCourses(data) {
  const genreNames = new Map(data.genres.map((g) => [g.id, g.name]));
  const slotsOf = (cycleId) => data.cycleSlots.filter((s) => s.cycle_id === cycleId).map((s) => ({
    id: s.id, weekday: s.weekday, startsAt: cut(s.starts_at), endsAt: cut(s.ends_at),
  }));
  return data.courses.map((course) => ({
    ...course,
    name: courseName(course, genreNames),
    cycles: data.cycles
      .filter((cycle) => cycle.courseId === course.id)
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
      .map((cycle) => ({ ...cycle, slots: slotsOf(cycle.id) })),
  }));
}

/**
 * The cycle a course is summarised by (odd/tasks/course-cycles D3): the one
 * covering today, else the next to start, else the last one; null without cycles.
 */
export function summaryCycle(cycles, today) {
  return cycleOn(cycles, today)
    ?? cycles.find((cycle) => cycle.startsOn > today)
    ?? cycles[cycles.length - 1]
    ?? null;
}

const CLASS_WEEKS = 8;

/**
 * The class dates of a course (from `namedCourses`) from `today` for eight weeks:
 * `[{ date, startsAt, endsAt }]`, cancelled ones included, as the schedule would give them
 * if nothing were cancelled.
 */
export function upcomingClassDates(course, today) {
  const rows = {
    rooms: [],
    courses: [{ id: course.id }],
    courseCycles: course.cycles.map((c) => ({
      id: c.id, course_id: course.id, starts_on: c.startsOn, ends_on: c.endsOn,
    })),
    cycleSlots: course.cycles.flatMap((c) => c.slots.map((s) => ({
      id: s.id, cycle_id: c.id, weekday: s.weekday, starts_at: s.startsAt, ends_at: s.endsAt,
    }))),
    classCancellations: [],
  };
  const dates = Array.from({ length: CLASS_WEEKS * 7 }, (_, offset) => addDays(today, offset));
  const { sessions, timeSlots } = sessionsOnDates(rows, { dates, days });
  const slotOf = new Map(timeSlots.map((t) => [t.id, t]));
  return sessions
    .map((s) => ({
      date: s.date, startsAt: slotOf.get(s.slotId).start, endsAt: slotOf.get(s.slotId).end,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt));
}
