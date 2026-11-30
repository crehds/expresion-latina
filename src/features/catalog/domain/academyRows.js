/**
 * Maps the catalog rows of the database to the academy-shaped object the public
 * pages are built from (see `createContent` in src/data/content.js), so the
 * pages and their selectors cannot tell the database from the static file.
 *
 * Pure: the rows, today's Lima date and the static weekday names come in; the
 * clock is never read here.
 */
import { cycleOn } from './monthRows';

const byPosition = (a, b) => a.position - b.position;

// Postgres prints a `time` as 'HH:MM:SS'; the schedule works in whole minutes.
const toMinute = (time) => time.slice(0, 5);

// The id the importer gave a slot, e.g. 't1900-2030', so ids match across both sources.
const slotIdOf = (start, end) => `t${start.replace(':', '')}-${end.replace(':', '')}`;

/**
 * A course is listed when one of its cycles covers today, with that cycle's
 * slots (odd/tasks/course-cycles D1).
 *
 * @param {object} rows `{genres, teachers, teacherGenres, holidays, rooms,
 *   courses, courseCycles, cycleSlots}` as the catalog adapter reads them
 * @param {{today: string, days: object[]}} context today's Lima date (ISO) and
 *   the static days, which name the weekdays
 */
export default function rowsToAcademy(rows, { today, days }) {
  const genres = [...rows.genres].sort(byPosition).map((genre) => ({
    id: genre.id,
    name: genre.name,
    slug: genre.id,
    kind: genre.kind,
    description: genre.description,
    accentColor: genre.accent_color,
    videoIds: genre.video_ids,
  }));

  const teachers = [...rows.teachers].sort(byPosition).map((teacher) => ({
    id: teacher.id,
    name: teacher.name,
    shortName: teacher.short_name,
    imageKey: teacher.image_key,
    genreIds: rows.teacherGenres
      .filter((link) => link.teacher_id === teacher.id)
      .sort(byPosition)
      .map((link) => link.genre_id),
    bio: teacher.bio,
    social: {
      facebook: teacher.facebook_url,
      instagram: teacher.instagram_url,
      tiktok: teacher.tiktok_url,
    },
    birthDate: teacher.birth_date,
    achievements: teacher.achievements,
    videoIds: teacher.video_ids,
  }));

  const cycles = rows.courseCycles.map((cycle) => ({
    id: cycle.id, courseId: cycle.course_id, startsOn: cycle.starts_on, endsOn: cycle.ends_on,
  }));
  // The course of each cycle that covers today.
  const active = new Map();
  rows.courses.forEach((course) => {
    const current = cycleOn(cycles.filter((cycle) => cycle.courseId === course.id), today);
    if (current) active.set(current.id, course);
  });
  const roomNames = new Map(rows.rooms.map((room) => [room.id, room.name]));
  const dayIds = new Map(days.map((day) => [day.weekday, day.id]));

  const activeSlots = rows.cycleSlots.filter((slot) => active.has(slot.cycle_id));

  const sessions = activeSlots
    .map((slot) => {
      const course = active.get(slot.cycle_id);
      return {
        id: slot.id,
        dayId: dayIds.get(slot.weekday),
        slotId: slotIdOf(toMinute(slot.starts_at), toMinute(slot.ends_at)),
        genreId: course.genre_id,
        teacherId: course.teacher_id,
        level: course.level,
        room: roomNames.get(course.room_id) ?? null,
        note: course.note,
      };
    });

  const slots = new Map();
  activeSlots.forEach((slot) => {
    const start = toMinute(slot.starts_at);
    const end = toMinute(slot.ends_at);
    slots.set(slotIdOf(start, end), {
      id: slotIdOf(start, end), start, end, label: `${start} - ${end}`,
    });
  });
  const timeSlots = [...slots.values()].sort(
    (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
  );

  const holidays = rows.holidays.map((holiday) => ({ day: holiday.day, name: holiday.name }));

  return {
    genres, teachers, sessions, timeSlots, holidays,
  };
}
