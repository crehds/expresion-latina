/**
 * The door to attendance by course (odd/tasks/business-model-d4-attendance S2-S8): the classes of
 * a range with their counts, one class's list, the admin's absences and make-ups, the absences and
 * make-ups of some plans, with their "Por la postergación" marks (and removing a make-up), and the
 * teacher linked to the signed-in account.
 *
 * The database is the authority. Codes: 42501 FORBIDDEN (not the admin, or not the course's linked
 * teacher); P0002 NOT_FOUND (an unknown plan or absence); 22023 and 23514 INVALID (not a class of
 * the plan, cancelled, not ended yet, a full plan, the limit reached, not a class to offer);
 * 23505 DUPLICATE (that class already has a make-up); 23503 IN_USE (an absence with a make-up).
 * Times go out and come back as HH:MM.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import { ok } from '../../../shared/backend/resultCodes';

const hhmm = (time) => time?.slice(0, 5) ?? null;

const toSummary = (r) => ({
  courseId: r.course_id,
  date: r.class_date,
  startsAt: hhmm(r.starts_at),
  endsAt: hhmm(r.ends_at),
  enrolled: r.enrolled,
  absences: r.absences,
  makeups: r.makeups,
  // Where a postponed class happens; null when not moved (the date and times above stay its key).
  newDate: r.new_date ?? null,
  newStartsAt: hhmm(r.new_starts_at),
  newEndsAt: hhmm(r.new_ends_at),
});

const toRosterRow = (r) => ({
  kind: r.kind,
  planId: r.plan_id,
  personId: r.person_id,
  name: r.display_name,
  planKind: r.plan_kind,
  planClassCount: r.plan_class_count,
  absent: r.absent,
  postponementMiss: r.postponement_miss ?? false,
  missed: r.missed_date ? { date: r.missed_date, startsAt: hhmm(r.missed_starts_at) } : null,
});

const toAbsence = (r) => ({
  planId: r.plan_id, classDate: r.class_date, startsAt: hhmm(r.starts_at),
});

const toMakeup = (r) => ({
  id: r.id,
  planId: r.plan_id,
  missedDate: r.missed_date,
  missedStartsAt: hhmm(r.missed_starts_at),
  makeupDate: r.makeup_date,
  makeupStartsAt: hhmm(r.makeup_starts_at),
});

const classArgs = ({ planId, date, startsAt }) => ({
  p_plan_id: planId, p_class_date: date, p_starts_at: startsAt,
});

export function createCourseAttendanceAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  return {
    /** The classes between `from` and `to` (at most 62 days) with their counts. */
    summaries: ({ from, to }) => run(
      (client) => client.rpc('class_summaries', { p_from: from, p_to: to }),
      (rows) => (rows ?? []).map(toSummary),
    ),

    /** One class's enrolled and make-ups; a teacher gets no ids. */
    roster: ({ courseId, date, startsAt }) => run(
      (client) => client.rpc('class_roster', {
        p_course_id: courseId, p_class_date: date, p_starts_at: startsAt,
      }),
      (rows) => (rows ?? []).map(toRosterRow),
    ),

    markAbsence: (request) => run((client) => client.rpc('admin_mark_absence', classArgs(request)), done),

    clearAbsence: (request) => run((client) => client.rpc('admin_clear_absence', classArgs(request)), done),

    /** "Por la postergación", a mark that is not an absence (INVALID: not ended or not moved). */
    markPostponementMiss: (request) => run(
      (client) => client.rpc('admin_mark_postponement_miss', classArgs(request)),
      done,
    ),

    clearPostponementMiss: (request) => run(
      (client) => client.rpc('admin_clear_postponement_miss', classArgs(request)),
      done,
    ),

    /** The move of the class keyed (date, startsAt): `{ id, newDate, ... }` or null. */
    postponementOf: ({ courseId, date, startsAt }) => run(
      (client) => client
        .from('class_postponements')
        .select('id, new_date, new_starts_at, new_ends_at')
        .eq('course_id', courseId)
        .eq('date', date)
        .eq('starts_at', startsAt),
      (rows) => (rows?.[0]
        ? {
          id: rows[0].id,
          newDate: rows[0].new_date,
          newStartsAt: hhmm(rows[0].new_starts_at),
          newEndsAt: hhmm(rows[0].new_ends_at),
        }
        : null),
    ),

    /** `missed` and `makeup` are `{ date, startsAt }`; returns `{ id }`. */
    recordMakeup: ({ planId, missed, makeup }) => run(
      (client) => client.rpc('admin_record_makeup', {
        p_plan_id: planId,
        p_missed_date: missed.date,
        p_missed_starts_at: missed.startsAt,
        p_makeup_date: makeup.date,
        p_makeup_starts_at: makeup.startsAt,
      }),
      (id) => ({ id }),
    ),

    /** Removes a make-up, so it no longer counts and its absence can be cleared. */
    removeMakeup: (id) => run((client) => client.rpc('admin_remove_makeup', { p_makeup_id: id }), done),

    /** Absences, make-ups and cancellation agreements of these plans (admin's or member's own). */
    forPlans: async (planIds) => {
      if (!planIds.length) {
        return ok({
          absences: [], makeups: [], agreements: [], misses: [],
        });
      }
      const absences = await run(
        (client) => client.from('class_absences').select('plan_id, class_date, starts_at').in('plan_id', planIds),
        (rows) => (rows ?? []).map(toAbsence),
      );
      if (!absences.ok) return absences;
      const makeups = await run(
        (client) => client
          .from('makeups')
          .select('id, plan_id, missed_date, missed_starts_at, makeup_date, makeup_starts_at')
          .in('plan_id', planIds),
        (rows) => (rows ?? []).map(toMakeup),
      );
      if (!makeups.ok) return makeups;
      const agreements = await run(
        (client) => client
          .from('cancellation_agreements')
          .select('id, plan_id, cancellation_id, postponement_id, kind, amount, method, refunded_on')
          .in('plan_id', planIds),
        (rows) => (rows ?? []).map((r) => ({
          id: r.id,
          planId: r.plan_id,
          cancellationId: r.cancellation_id,
          postponementId: r.postponement_id ?? null,
          kind: r.kind,
          amount: r.amount == null ? null : Number(r.amount),
          method: r.method ?? null,
          refundedOn: r.refunded_on ?? null,
        })),
      );
      if (!agreements.ok) return agreements;
      // The "Por la postergación" marks: `postponementId` is the catalog's class_postponements id.
      const misses = await run(
        (client) => client.from('postponement_misses').select('plan_id, postponement_id').in('plan_id', planIds),
        (rows) => (rows ?? []).map((r) => ({
          planId: r.plan_id, postponementId: r.postponement_id,
        })),
      );
      if (!misses.ok) return misses;
      return ok({
        absences: absences.data,
        makeups: makeups.data,
        agreements: agreements.data,
        misses: misses.data,
      });
    },

    /** `{ teacherId }` of the teacher linked to this account, or null. */
    myTeacher: (accountId) => run(
      (client) => client.from('teacher_accounts').select('teacher_id').eq('profile_id', accountId),
      (rows) => (rows?.[0] ? { teacherId: rows[0].teacher_id } : null),
    ),
  };
}

export default createCourseAttendanceAdapter;
