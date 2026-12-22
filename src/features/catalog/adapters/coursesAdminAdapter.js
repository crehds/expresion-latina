/**
 * The door the courses admin screens use to write courses, their cycles and
 * the weekly slots of each cycle (S3-S8; odd/tasks/course-cycles S1-S5). Reads
 * of genres, teachers, rooms, holidays and the cycle slots come from
 * `loadCatalog`; this adapter adds what that one lacks: the prices and the
 * writes. Only an administrator can write; the database enforces it.
 *
 * Nothing here is atomic, because supabase-js has no transaction:
 * - `createCourse` inserts the course, then its first cycle, then that cycle's
 *   slots; `createCycle` inserts a cycle, then its slots. When a later insert
 *   fails, what was just inserted is deleted (best effort) and the failure is
 *   returned.
 * - `saveSlots` updates changed slots, inserts new ones, then deletes removed
 *   ones, and stops at the first failure, so a class refused by the database
 *   (a rental holds the time) leaves the cycle as it was. A new slot with the
 *   weekday and start of a removed one updates that row instead (the unique
 *   key). A removed slot whose weekday and start a changed slot moves onto is
 *   deleted first, so the unique key lets the move through. A failure part way
 *   leaves the earlier statements applied; the screen reloads the slots to show
 *   what is stored.
 * - `cancelClassDate` inserts the cancellation, then its reason when given; a
 *   reason that cannot be stored removes the cancellation just inserted.
 * A reason is `{ id, party, label, detail }`; a record from before has only the detail.
 * A repeated weekday and start is refused here with INVALID, because the unique
 * violation (23505) has no result code of its own.
 */
import { RESULT_CODES, fail, ok } from '../../../shared/backend/resultCodes';
import { createDetailedRunner } from '../../../shared/backend/lockDetail';
import requireRows from './requireRows';
import { toPlans } from '../../subscriptions/adapters/subscriptionRows';

const COURSE_COLUMNS = 'id, genre_id, teacher_id, room_id, level, note, course_price, starts_on, ends_on';
const CYCLE_COLUMNS = 'id, course_id, starts_on, ends_on, monthly_price';

const money = (value) => (value === null ? null : Number(value));

const toCourse = (row) => ({
  id: row.id,
  genreId: row.genre_id,
  teacherId: row.teacher_id,
  roomId: row.room_id,
  level: row.level,
  note: row.note,
  coursePrice: money(row.course_price),
  startsOn: row.starts_on,
  endsOn: row.ends_on,
});

const toCourseRow = (course) => ({
  genre_id: course.genreId,
  teacher_id: course.teacherId,
  room_id: course.roomId,
  level: course.level,
  note: course.note,
  course_price: course.coursePrice,
  starts_on: course.startsOn,
  ends_on: course.endsOn,
});

const toCycle = (row) => ({
  id: row.id,
  courseId: row.course_id,
  startsOn: row.starts_on,
  endsOn: row.ends_on,
  monthlyPrice: money(row.monthly_price),
});

const toCycleRow = (cycle) => ({
  starts_on: cycle.startsOn, ends_on: cycle.endsOn, monthly_price: cycle.monthlyPrice,
});

const toSlotRow = (slot) => ({
  weekday: slot.weekday, starts_at: slot.startsAt, ends_at: slot.endsAt,
});

// The arguments every agreement rpc shares after what it is for.
const agreementArgs = ({
  kind, compensation, amount, method, refundedOn, note,
}) => ({
  p_kind: kind,
  p_compensation: compensation ? toPlans([compensation])[0] : null,
  p_amount: amount ?? null,
  p_method: method ?? null,
  p_refunded_on: refundedOn ?? null,
  p_note: note || null,
});

const REASON_KIND = 'class_change_reasons(id, party, label)';

// A one-to-one embed comes as an object; accept a list too.
const toReason = (embed, textKey) => {
  const row = [embed].flat()[0];
  if (!row) return null;
  const kind = [row.class_change_reasons].flat()[0];
  return {
    id: kind?.id ?? null,
    party: kind?.party ?? null,
    label: kind?.label ?? null,
    detail: row[textKey] ?? null,
  };
};

// The columns of a reason row, or null when there is nothing to keep.
const reasonColumns = ({ reasonId, detail }, textKey) => (reasonId || detail
  ? { reason_id: reasonId ?? null, [textKey]: detail ?? null }
  : null);

const hasRepeat = (slots) => new Set(slots.map((s) => `${s.weekday}|${s.startsAt}`)).size !== slots.length;

export function createCoursesAdminAdapter(getClient) {
  const run = createDetailedRunner(getClient);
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

  const insertSlots = (cycleId, slots) => (client) => client
    .from('cycle_slots')
    .insert(slots.map((slot) => ({ cycle_id: cycleId, ...toSlotRow(slot) })));

  // Inserts a row and then `next(id)`; when `next` fails, deletes the row (best effort).
  const insertThen = async (table, row, next) => {
    const created = await run(
      (client) => client.from(table).insert(row).select('id').single(),
      (answer) => ({ id: answer.id }),
    );
    if (!created.ok) return created;
    const after = await next(created.data.id);
    if (after.ok) return created;
    await run((client) => client.from(table).delete().eq('id', created.data.id), done);
    return after;
  };

  const addCycle = (courseId, cycle) => insertThen(
    'course_cycles',
    { course_id: courseId, ...toCycleRow(cycle) },
    async (id) => (cycle.slots.length ? run(insertSlots(id, cycle.slots), done) : ok(null)),
  );

  return {
    listCourses: () => run(
      (client) => client.from('courses').select(COURSE_COLUMNS).order('starts_on'),
      (rows) => (rows ?? []).map(toCourse),
    ),

    /** `cycle` is the first one: `{ startsOn, endsOn, monthlyPrice, slots }`. */
    createCourse: async (course, cycle) => {
      if (hasRepeat(cycle.slots)) return fail(RESULT_CODES.INVALID);
      return insertThen('courses', toCourseRow(course), (id) => addCycle(id, cycle));
    },

    updateCourse: (id, course) => run(
      touching((client) => client.from('courses').update(toCourseRow(course)).eq('id', id)),
      done,
    ),

    removeCourse: (id) => run(touching((client) => client.from('courses').delete().eq('id', id)), done),

    saveSlots: async (cycleId, slots) => {
      if (hasRepeat(slots)) return fail(RESULT_CODES.INVALID);
      return run(
        async (client) => {
          const stored = await client.from('cycle_slots')
            .select('id, weekday, starts_at').eq('cycle_id', cycleId);
          if (stored.error) return stored;
          const kept = new Set(slots.filter((s) => s.id).map((s) => s.id));
          const gone = (stored.data ?? []).filter((row) => !kept.has(row.id));
          const reuse = (s) => gone.find(
            (row) => row.weekday === s.weekday && row.starts_at.slice(0, 5) === s.startsAt,
          );
          const fresh = slots.filter((s) => !s.id);
          const reused = fresh.filter(reuse).map((s) => ({ ...s, id: reuse(s).id }));
          const reusedIds = reused.map((s) => s.id);
          const removed = gone.filter((row) => !reusedIds.includes(row.id));
          const changed = [...slots.filter((s) => s.id), ...reused];
          const added = fresh.filter((s) => !reuse(s));
          const movedOnto = new Set(slots.filter((s) => s.id).map((s) => `${s.weekday} ${s.startsAt}`));
          const freesAMove = (row) => movedOnto.has(`${row.weekday} ${row.starts_at?.slice(0, 5)}`);
          const deleting = (rows) => (rows.length
            ? [touching((c) => c.from('cycle_slots').delete().in('id', rows.map((row) => row.id)))]
            : []);
          return inOrder([
            ...deleting(removed.filter(freesAMove)),
            ...changed.map((s) => touching((c) => c.from('cycle_slots').update(toSlotRow(s)).eq('id', s.id))),
            ...(added.length ? [insertSlots(cycleId, added)] : []),
            ...deleting(removed.filter((row) => !freesAMove(row))),
          ])(client);
        },
        done,
      );
    },

    /** Every cycle of every course, oldest first; slots come from the catalog. */
    listCycles: () => run(
      (client) => client.from('course_cycles').select(CYCLE_COLUMNS).order('starts_on'),
      (rows) => (rows ?? []).map(toCycle),
    ),

    createCycle: async (courseId, cycle) => {
      if (hasRepeat(cycle.slots)) return fail(RESULT_CODES.INVALID);
      return addCycle(courseId, cycle);
    },

    /** Writes the dates and the price; the slots go through `saveSlots`. */
    updateCycle: (id, cycle) => run(
      touching((client) => client.from('course_cycles').update(toCycleRow(cycle)).eq('id', id)),
      done,
    ),

    /** What a class change can be put down to. */
    listChangeReasons: () => run(
      (client) => client.from('class_change_reasons').select('id, party, label').order('position'),
      (rows) => rows ?? [],
    ),

    /** One date of a course, with the private reason when given (S7). */
    listCancellations: () => run(
      (client) => client
        .from('class_cancellations')
        .select(`id, course_id, date, starts_at, class_cancellation_reasons(reason, ${REASON_KIND})`)
        .order('date'),
      (rows) => (rows ?? []).map((r) => ({
        id: r.id,
        courseId: r.course_id,
        date: r.date,
        startsAt: r.starts_at.slice(0, 5),
        reason: toReason(r.class_cancellation_reasons, 'reason'),
      })),
    ),

    /** The cancellation, then the reason when given; a failed reason removes the cancellation. */
    cancelClassDate: async ({
      courseId, date, startsAt, ...why
    }) => {
      const created = await run(
        (client) => client
          .from('class_cancellations')
          .insert({ course_id: courseId, date, starts_at: startsAt })
          .select('id')
          .single(),
        (answer) => ({ id: answer.id }),
      );
      const reason = reasonColumns(why, 'reason');
      if (!created.ok || !reason) return created;
      const stored = await run(
        (client) => client
          .from('class_cancellation_reasons')
          .insert({ cancellation_id: created.data.id, ...reason }),
        done,
      );
      if (stored.ok) return created;
      await run((client) => client.from('class_cancellations').delete().eq('id', created.data.id), done);
      return stored;
    },

    /** OVERLAP when a rental took the slot meanwhile; IN_USE when the class has agreements. */
    restoreClassDate: (id) => run(
      touching((client) => client.from('class_cancellations').delete().eq('id', id)),
      done,
    ),

    /**
     * Every agreement recorded, with its internal note (S6 D3, D4): of a plan for a cancelled,
     * postponed or replaced class, or of a single-class sign-up (`signupId`, no plan).
     */
    listAgreements: async () => {
      const agreements = await run(
        (client) => client
          .from('cancellation_agreements')
          .select('id, cancellation_id, postponement_id, replacement_id, signup_id, plan_id, kind, compensation_id, amount, method, refunded_on, discount_used_by')
          .order('created_at'),
        (rows) => rows ?? [],
      );
      if (!agreements.ok || !agreements.data.length) return agreements.ok ? ok([]) : agreements;
      const notes = await run(
        (client) => client.from('cancellation_agreement_notes').select('agreement_id, note'),
        (rows) => new Map((rows ?? []).map((r) => [r.agreement_id, r.note])),
      );
      if (!notes.ok) return notes;
      return ok(agreements.data.map((r) => ({
        id: r.id,
        cancellationId: r.cancellation_id,
        postponementId: r.postponement_id ?? null,
        replacementId: r.replacement_id ?? null,
        signupId: r.signup_id ?? null,
        planId: r.plan_id,
        kind: r.kind,
        compensationId: r.compensation_id,
        amount: money(r.amount),
        method: r.method,
        refundedOn: r.refunded_on,
        discountUsedBy: r.discount_used_by,
        note: notes.data.get(r.id) ?? null,
      })));
    },

    /**
     * Records (or replaces) the agreement of one plan for one cancelled class. `kind` 'makeup' |
     * 'compensation' take `compensation` `{ cycleId, firstClass, classCount }` (the plan of the
     * S/ 0
     * subscription); 'discount' | 'refund' take `amount` and, for a refund, `method` and
     * `refundedOn`. Returns `{ id }`; INVALID for a refused value, NOT_FOUND for an unknown id.
     */
    recordAgreement: ({
      cancellationId, planId, ...rest
    }) => run(
      (client) => client.rpc('admin_record_agreement', {
        p_cancellation_id: cancellationId, p_plan_id: planId, ...agreementArgs(rest),
      }),
      (id) => ({ id }),
    ),

    /** The same for a postponed class, only for a plan marked "Por la postergación" (D6). */
    recordPostponementAgreement: ({
      postponementId, planId, ...rest
    }) => run(
      (client) => client.rpc('admin_record_postponement_agreement', {
        p_postponement_id: postponementId, p_plan_id: planId, ...agreementArgs(rest),
      }),
      (id) => ({ id }),
    ),

    /** The same for someone enrolled in a replaced class; it does not change their attendance. */
    recordReplacementAgreement: ({ replacementId, planId, ...rest }) => run(
      (client) => client.rpc('admin_record_replacement_agreement', {
        p_replacement_id: replacementId, p_plan_id: planId, ...agreementArgs(rest),
      }),
      (id) => ({ id }),
    ),

    /** The same for a sign-up of a cancelled or postponed single class: its place comes free. */
    recordSignupAgreement: ({ signupId, ...rest }) => run(
      (client) => client.rpc('admin_record_single_class_agreement', {
        p_subscription_id: signupId, ...agreementArgs(rest),
      }),
      (id) => ({ id }),
    ),

    /** Removes an agreement and the subscription it created. */
    removeAgreement: (id) => run((client) => client.rpc('admin_remove_agreement', { p_agreement_id: id }), done),

    /**
     * Marks an open discount as used by the person's next subscription to the course (D5). INVALID
     * for a subscription of another person or a discount that is not one; DUPLICATE when used.
     */
    useDiscount: ({ agreementId, subscriptionId }) => run(
      (client) => client.rpc('admin_use_discount', { p_agreement_id: agreementId, p_subscription_id: subscriptionId }),
      done,
    ),

    /** Who gives one class instead of the titular, with the private reason when given (S3). */
    listReplacements: () => run(
      (client) => client
        .from('class_replacements')
        .select(`id, course_id, date, starts_at, teacher_id, class_replacement_notes(note, ${REASON_KIND})`)
        .order('date')
        .order('starts_at')
        .order('id'),
      (rows) => (rows ?? []).map((r) => ({
        id: r.id,
        courseId: r.course_id,
        date: r.date,
        startsAt: r.starts_at.slice(0, 5),
        teacherId: r.teacher_id,
        reason: toReason(r.class_replacement_notes, 'note'),
      })),
    ),

    /**
     * Records or changes who gives the class, then stores or clears its reason. Saving
     * again is safe: a failed reason leaves the replacement saved, and a retry repeats both.
     */
    saveReplacement: async ({
      courseId, date, startsAt, teacherId, ...why
    }) => {
      const saved = await run(
        (client) => client
          .from('class_replacements')
          .upsert(
            {
              course_id: courseId, date, starts_at: startsAt, teacher_id: teacherId,
            },
            { onConflict: 'course_id,date,starts_at' },
          )
          .select('id')
          .single(),
        (answer) => ({ id: answer.id }),
      );
      if (!saved.ok) return saved;
      const { id } = saved.data;
      const reason = reasonColumns(why, 'note');
      const stored = await run(
        (client) => (reason
          ? client.from('class_replacement_notes').upsert({ replacement_id: id, ...reason })
          : client.from('class_replacement_notes').delete().eq('replacement_id', id)),
        done,
      );
      return stored.ok ? saved : stored;
    },

    removeReplacement: (id) => run(
      touching((client) => client.from('class_replacements').delete().eq('id', id)),
      done,
    ),

    /** The classes moved to another date or hours, with the private reason when given (S5). */
    listPostponements: () => run(
      (client) => client
        .from('class_postponements')
        .select(`id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at, class_postponement_reasons(reason, ${REASON_KIND})`)
        .order('date')
        .order('starts_at'),
      (rows) => (rows ?? []).map((r) => ({
        id: r.id,
        courseId: r.course_id,
        date: r.date,
        startsAt: r.starts_at.slice(0, 5),
        newDate: r.new_date,
        newStartsAt: r.new_starts_at.slice(0, 5),
        newEndsAt: r.new_ends_at.slice(0, 5),
        reason: toReason(r.class_postponement_reasons, 'reason'),
      })),
    ),

    /** The move, then the reason when given; a failed reason removes it. OVERLAP: room taken. */
    postponeClass: async ({
      courseId, date, startsAt, newDate, newStartsAt, newEndsAt, ...why
    }) => {
      const created = await run(
        (client) => client
          .from('class_postponements')
          .insert({
            course_id: courseId,
            date,
            starts_at: startsAt,
            new_date: newDate,
            new_starts_at: newStartsAt,
            new_ends_at: newEndsAt,
          })
          .select('id')
          .single(),
        (answer) => ({ id: answer.id }),
      );
      const reason = reasonColumns(why, 'reason');
      if (!created.ok || !reason) return created;
      const stored = await run(
        (client) => client.from('class_postponement_reasons').insert({ postponement_id: created.data.id, ...reason }),
        done,
      );
      if (stored.ok) return created;
      await run((client) => client.from('class_postponements').delete().eq('id', created.data.id), done);
      return stored;
    },

    /** Moves a moved class again (S6), then stores or clears its reason. IN_USE: it has marks. */
    repostponeClass: async (id, {
      newDate, newStartsAt, newEndsAt, ...why
    }) => {
      const moved = await run(
        touching((client) => client.from('class_postponements').update({
          new_date: newDate, new_starts_at: newStartsAt, new_ends_at: newEndsAt,
        }).eq('id', id)),
        done,
      );
      if (!moved.ok) return moved;
      const reason = reasonColumns(why, 'reason');
      return run(
        (client) => (reason
          ? client.from('class_postponement_reasons').upsert({ postponement_id: id, ...reason })
          : client.from('class_postponement_reasons').delete().eq('postponement_id', id)),
        done,
      );
    },

    /** IN_USE when the class has marks; OVERLAP when something took the original slot. */
    undoPostponement: (id) => run(
      touching((client) => client.from('class_postponements').delete().eq('id', id)),
      done,
    ),

    /** What occupies the room in the new hours: `{ kind, label, startsAt, endsAt }`. */
    postponementClashes: ({
      date, startsAt, endsAt, excludeId,
    }) => run(
      (client) => client.rpc('admin_single_class_clashes', {
        p_day: date, p_starts_at: startsAt, p_ends_at: endsAt, p_exclude: excludeId ?? null,
      }),
      (rows) => (rows ?? []).map((r) => ({
        kind: r.kind,
        label: r.label,
        startsAt: r.starts_at.slice(0, 5),
        endsAt: r.ends_at.slice(0, 5),
      })),
    ),

    /** The ids of the plans marked "Por la postergación" for one postponement. */
    listPostponementMisses: (postponementId) => run(
      (client) => client.from('postponement_misses').select('plan_id').eq('postponement_id', postponementId),
      (rows) => (rows ?? []).map((r) => r.plan_id),
    ),

    removeCycle: (id) => run(touching((client) => client.from('course_cycles').delete().eq('id', id)), done),
  };
}

export default createCoursesAdminAdapter;
