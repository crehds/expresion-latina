/**
 * Maps the catalog rows of the database to the academy-shaped object the public
 * pages are built from (see `createContent` in src/data/content.js), so the
 * pages and their selectors know nothing of tables.
 *
 * Pure: the rows, today's Lima date and the static weekday names come in; the
 * clock is never read here.
 */
import { addDays, weekdayOf } from '../../../shared/limaCalendar';
import formatPhone from '../../people/domain/phone';
import { cycleOn } from './monthRows';

// Today and the seven days after it: the public week (today..+6) and the admin
// attendance window (today..+7).
const WEEK_DATES = 8;

const byPosition = (a, b) => a.position - b.position;

// Postgres prints a `time` as 'HH:MM:SS'; the schedule works in whole minutes.
const toMinute = (time) => time.slice(0, 5);

// The id of a slot, e.g. 't1900-2030'.
const slotIdOf = (start, end) => `t${start.replace(':', '')}-${end.replace(':', '')}`;

/**
 * The sessions (and the time slots they reference) of the given ISO dates, each
 * from the cycle covering that date, cancelled dates already left out. Works
 * for any date, so a form can show the classes of a future day. A postponed class
 * is on its new date; `keepMoved` also keeps it on its original date, marked `movedTo`.
 *
 * @param {object} rows the catalog rows, as for `rowsToAcademy` (needs rooms,
 *   courses, courseCycles, cycleSlots and, optionally, classCancellations)
 * @param {{dates: string[], days: object[]}} context the dates and the static days
 * @returns {{sessions: object[], timeSlots: object[]}}
 */
export function sessionsOnDates(rows, { dates, days, keepMoved = false }) {
  const cycles = rows.courseCycles.map((cycle) => ({
    id: cycle.id, courseId: cycle.course_id, startsOn: cycle.starts_on, endsOn: cycle.ends_on,
  }));
  const roomNames = new Map(rows.rooms.map((room) => [room.id, room.name]));
  const dayIds = new Map(days.map((day) => [day.weekday, day.id]));

  // Each date takes the cycle covering that date, so a course starting, ending or
  // changing its hours mid-week shows on the right days (odd/tasks/admin-polish S13).
  // A cancelled date leaves the schedule: same course, date and start (S7).
  const cancelled = new Set((rows.classCancellations ?? [])
    .map((c) => `${c.course_id}|${c.date}|${toMinute(c.starts_at)}`));
  // A replaced class keeps its titular and also names who gives it
  // (odd/tasks/teacher-replacements S4).
  const replacedBy = new Map((rows.classReplacements ?? [])
    .map((r) => [`${r.course_id}|${r.date}|${toMinute(r.starts_at)}`, r.teacher_id]));

  // A postponed class keeps its original key; it leaves its original date (which only the public
  // schedule keeps, as `movedTo`) and happens at its new date and time in the course's room.
  const keyOf = (courseId, date, start) => `${courseId}|${date}|${toMinute(start)}`;
  const postponed = new Map((rows.classPostponements ?? [])
    .map((p) => [keyOf(p.course_id, p.date, p.starts_at), p]));
  const courseCycles = (course) => cycles.filter((cycle) => cycle.courseId === course.id);
  const slotsOf = (course, date) => {
    const current = cycleOn(courseCycles(course), date);
    if (!current) return [];
    return rows.cycleSlots
      .filter((slot) => slot.cycle_id === current.id && slot.weekday === weekdayOf(date));
  };

  const entries = dates.flatMap((date) => rows.courses.flatMap((course) => slotsOf(course, date)
    .filter((slot) => !cancelled.has(keyOf(course.id, date, slot.starts_at)))
    .flatMap((slot) => {
      const move = postponed.get(keyOf(course.id, date, slot.starts_at));
      if (!move) {
        return [{
          slot, course, date, start: slot.starts_at, end: slot.ends_at,
        }];
      }
      return keepMoved ? [{
        slot,
        course,
        date,
        start: slot.starts_at,
        end: slot.ends_at,
        movedTo: {
          date: move.new_date,
          startsAt: toMinute(move.new_starts_at),
          endsAt: toMinute(move.new_ends_at),
        },
      }] : [];
    })));
  (rows.classPostponements ?? []).filter((m) => dates.includes(m.new_date)).forEach((move) => {
    const course = rows.courses.find((candidate) => candidate.id === move.course_id);
    const slot = course && slotsOf(course, move.date)
      .find((candidate) => toMinute(candidate.starts_at) === toMinute(move.starts_at));
    if (!slot || cancelled.has(keyOf(move.course_id, move.date, move.starts_at))) return;
    entries.push({
      slot,
      course,
      date: move.new_date,
      start: move.new_starts_at,
      end: move.new_ends_at,
      weekday: weekdayOf(move.new_date),
      postponedFrom: { date: move.date, startsAt: toMinute(move.starts_at) },
      id: `${slot.id}:${move.date}:moved`,
    });
  });

  const sessions = entries.map((entry) => {
    const {
      slot, course, date, start, end, movedTo, postponedFrom,
    } = entry;
    const replacementTeacherId = replacedBy.get(
      keyOf(course.id, postponedFrom?.date ?? date, postponedFrom?.startsAt ?? slot.starts_at),
    );
    return {
      id: entry.id ?? `${slot.id}:${date}`,
      date,
      dayId: dayIds.get(entry.weekday ?? slot.weekday),
      slotId: slotIdOf(toMinute(start), toMinute(end)),
      genreId: course.genre_id,
      teacherId: course.teacher_id,
      level: course.level,
      room: roomNames.get(course.room_id) ?? null,
      note: course.note,
      ...(replacementTeacherId ? { replacementTeacherId } : {}),
      ...(movedTo ? { movedTo } : {}),
      ...(postponedFrom ? { postponedFrom } : {}),
    };
  });

  const slots = new Map();
  entries.forEach(({ start: from, end: to }) => {
    const start = toMinute(from);
    const end = toMinute(to);
    slots.set(slotIdOf(start, end), {
      id: slotIdOf(start, end), start, end, label: `${start} - ${end}`,
    });
  });
  const timeSlots = [...slots.values()].sort(
    (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end),
  );

  return { sessions, timeSlots };
}

/**
 * The sessions of the next eight dates, each from the cycle covering that date
 * (odd/tasks/course-cycles D1) and carrying its ISO `date`.
 *
 * @param {object} rows `{genres, teachers, teacherGenres, holidays, rooms,
 *   courses, courseCycles, cycleSlots, classCancellations?,
 *   rentalBlocks?, singleClassOffers?, cancelledSingleClasses?, studio?, videos?,
 *   reviews?}` as the catalog adapter reads them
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
  }));

  const teachers = [...rows.teachers].sort(byPosition).map((teacher) => ({
    id: teacher.id,
    name: teacher.name,
    shortName: teacher.short_name,
    imageKey: teacher.image_key,
    photoPath: teacher.photo_path,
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
  }));

  const { sessions, timeSlots } = sessionsOnDates(rows, {
    dates: Array.from({ length: WEEK_DATES }, (_, offset) => addDays(today, offset)),
    days,
    keepMoved: true,
  });

  const holidays = rows.holidays.map((holiday) => ({ day: holiday.day, name: holiday.name }));

  const dates = new Set(Array.from({ length: WEEK_DATES }, (_, offset) => addDays(today, offset)));
  const dayIds = new Map(days.map((day) => [day.weekday, day.id]));
  const roomNames = new Map(rows.rooms.map((room) => [room.id, room.name]));
  // Public rentals (S9): never sessions, so nothing confirms attendance on them.
  const rentalBlocks = (rows.rentalBlocks ?? [])
    .filter((block) => dates.has(block.date))
    .map((block) => ({
      id: `${block.room_id}:${block.date}:${toMinute(block.starts_at)}`,
      date: block.date,
      dayId: dayIds.get(weekdayOf(block.date)),
      start: toMinute(block.starts_at),
      end: toMinute(block.ends_at),
      room: roomNames.get(block.room_id) ?? null,
      title: block.title ?? null,
    }));

  // The academy's single classes that have not ended (the public view lists nothing else). All of
  // them, not only this week's: each has its own page. The schedule picks the day.
  const singleClasses = (rows.singleClassOffers ?? []).map((offer) => ({
    id: offer.id,
    name: offer.name,
    genreId: offer.genre_id,
    teacherId: offer.teacher_id,
    date: offer.day,
    start: toMinute(offer.starts_at),
    end: toMinute(offer.ends_at),
    price: Number(offer.price),
    places: offer.places,
    placesLeft: offer.places_left,
    movedFrom: offer.moved_from_day ? {
      date: offer.moved_from_day,
      start: toMinute(offer.moved_from_starts_at),
      end: toMinute(offer.moved_from_ends_at),
    } : null,
  }));
  const cancelledSingleClasses = (rows.cancelledSingleClasses ?? []).map((single) => ({
    id: single.id,
    name: single.name,
    date: single.day,
    start: toMinute(single.starts_at),
    end: toMinute(single.ends_at),
  }));

  // The table holds one row, which nobody can delete.
  const row = rows.studio?.[0] ?? {};
  const studio = {
    name: row.name,
    address: row.address,
    city: row.city,
    country: row.country,
    whatsapp: formatPhone(row.whatsapp),
    email: row.email,
    social: { facebook: row.facebook_url, instagram: row.instagram_url },
    mapEmbedUrl: row.map_embed_url,
  };

  const videos = [...rows.videos ?? []].sort(byPosition).map((video) => ({
    id: video.id,
    title: video.title,
    assetKey: video.asset_key,
    youtubeId: video.youtube_id,
    genreId: video.genre_id,
    teacherId: video.teacher_id,
    position: video.position,
  }));

  const reviews = [...rows.reviews ?? []].sort(byPosition).map((review) => ({
    id: review.id,
    author: review.author,
    text: review.body,
    source: review.source,
    sourceUrl: review.source_url,
    position: review.position,
  }));

  return {
    studio,
    genres,
    teachers,
    videos,
    reviews,
    sessions,
    timeSlots,
    holidays,
    rentalBlocks,
    singleClasses,
    cancelledSingleClasses,
  };
}
