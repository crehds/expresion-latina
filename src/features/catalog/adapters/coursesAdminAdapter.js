/**
 * The door the courses admin screen uses to write courses, their weekly slots
 * and their cycles (S3-S8). Reads of genres, teachers, rooms, holidays and the
 * slots of every course come from `loadCatalog`; this adapter only adds what that
 * one lacks: `monthly_price`, the writes, and `course_cycles` (admin only).
 * Only an administrator can write; the database enforces it.
 *
 * Nothing here is atomic, because supabase-js has no transaction:
 * - `createCourse` inserts the course and then its slots. If the slots fail it
 *   deletes the new course (best effort) and returns the failure.
 * - `saveSlots` deletes removed slots, updates changed ones, then inserts new
 *   ones, and stops at the first failure. A failure part way leaves the earlier
 *   statements applied; the screen reloads the slots to show what is stored.
 * A repeated weekday and start is refused here with INVALID, because the unique
 * violation (23505) has no result code of its own.
 */
import { RESULT_CODES, fail } from '../../../shared/backend/resultCodes';
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from './requireRows';

const COURSE_COLUMNS = 'id, genre_id, teacher_id, room_id, level, note, monthly_price, starts_on, ends_on';
const CYCLE_COLUMNS = 'id, course_id, starts_on, ends_on';

const toCourse = (row) => ({
  id: row.id,
  genreId: row.genre_id,
  teacherId: row.teacher_id,
  roomId: row.room_id,
  level: row.level,
  note: row.note,
  monthlyPrice: row.monthly_price === null ? null : Number(row.monthly_price),
  startsOn: row.starts_on,
  endsOn: row.ends_on,
});

const toCourseRow = (course) => ({
  genre_id: course.genreId,
  teacher_id: course.teacherId,
  room_id: course.roomId,
  level: course.level,
  note: course.note,
  monthly_price: course.monthlyPrice,
  starts_on: course.startsOn,
  ends_on: course.endsOn,
});

const toCycle = (row) => ({
  id: row.id, courseId: row.course_id, startsOn: row.starts_on, endsOn: row.ends_on,
});

const toCycleRow = (cycle) => ({ starts_on: cycle.startsOn, ends_on: cycle.endsOn });

const toSlotRow = (slot) => ({
  weekday: slot.weekday, starts_at: slot.startsAt, ends_at: slot.endsAt,
});

const hasRepeat = (slots) => new Set(slots.map((s) => `${s.weekday}|${s.startsAt}`)).size !== slots.length;

export function createCoursesAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  // Statements run in order and stop at the first error.
  const inOrder = (statements) => async (client) => {
    for (let i = 0; i < statements.length; i += 1) {
      // eslint-disable-next-line no-await-in-loop -- each statement follows the one before
      const answer = await statements[i](client);
      if (answer.error) return answer;
    }
    return { data: null, error: null };
  };

  // An UPDATE or DELETE asks for the ids it touched; none back means NOT_FOUND.
  const touching = (statement) => async (client) => requireRows(await statement(client).select('id'));

  const insertSlots = (courseId, slots) => (client) => client
    .from('course_slots')
    .insert(slots.map((slot) => ({ course_id: courseId, ...toSlotRow(slot) })));

  return {
    listCourses: () => run(
      (client) => client.from('courses').select(COURSE_COLUMNS).order('starts_on'),
      (rows) => (rows ?? []).map(toCourse),
    ),

    createCourse: async (course, slots) => {
      if (hasRepeat(slots)) return fail(RESULT_CODES.INVALID);
      const created = await run(
        (client) => client.from('courses').insert(toCourseRow(course)).select('id').single(),
        (row) => ({ id: row.id }),
      );
      if (!created.ok || slots.length === 0) return created;
      const written = await run(insertSlots(created.data.id, slots), done);
      if (written.ok) return created;
      await run((client) => client.from('courses').delete().eq('id', created.data.id), done);
      return written;
    },

    updateCourse: (id, course) => run(
      touching((client) => client.from('courses').update(toCourseRow(course)).eq('id', id)),
      done,
    ),

    removeCourse: (id) => run(touching((client) => client.from('courses').delete().eq('id', id)), done),

    saveSlots: async (courseId, slots) => {
      if (hasRepeat(slots)) return fail(RESULT_CODES.INVALID);
      return run(
        async (client) => {
          const stored = await client.from('course_slots').select('id').eq('course_id', courseId);
          if (stored.error) return stored;
          const kept = new Set(slots.filter((s) => s.id).map((s) => s.id));
          const removed = (stored.data ?? []).map((row) => row.id).filter((id) => !kept.has(id));
          const changed = slots.filter((s) => s.id);
          const added = slots.filter((s) => !s.id);
          return inOrder([
            ...(removed.length ? [touching((c) => c.from('course_slots').delete().in('id', removed))] : []),
            ...changed.map((s) => touching((c) => c.from('course_slots').update(toSlotRow(s)).eq('id', s.id))),
            ...(added.length ? [insertSlots(courseId, added)] : []),
          ])(client);
        },
        done,
      );
    },

    listCycles: (courseId) => run(
      (client) => client.from('course_cycles').select(CYCLE_COLUMNS).eq('course_id', courseId).order('starts_on'),
      (rows) => (rows ?? []).map(toCycle),
    ),

    createCycle: (courseId, cycle) => run(
      (client) => client.from('course_cycles').insert({ course_id: courseId, ...toCycleRow(cycle) }),
      done,
    ),

    updateCycle: (id, cycle) => run(
      touching((client) => client.from('course_cycles').update(toCycleRow(cycle)).eq('id', id)),
      done,
    ),

    removeCycle: (id) => run(touching((client) => client.from('course_cycles').delete().eq('id', id)), done),
  };
}

export default createCoursesAdminAdapter;
