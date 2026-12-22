/**
 * A member's own single-class sign-ups and a teacher's single classes (S5, S8, design D6).
 * Members cannot read `single_classes`, so everything goes through the security-definer
 * functions of 20261209130000_single_class_signups.sql: `my_single_class_signups()`,
 * `my_single_classes(p_from, p_to)` and `single_class_roster(p_class_id)` (names and attendance
 * only). Failures carry a result code, nothing of the error.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';

// A time column arrives as "19:00:00"; the screens show "19:00".
const hhmm = (time) => time.slice(0, 5);

export function createMySingleClassesAdapter(getClient) {
  const run = createRequestRunner(getClient);

  return {
    /** The member's sign-ups, newest class first. */
    listSignups: () => run(
      (client) => client.rpc('my_single_class_signups'),
      (rows) => (rows ?? []).map((r) => ({
        subscriptionId: r.subscription_id,
        classId: r.single_class_id,
        name: r.name,
        day: r.day,
        startsAt: hhmm(r.starts_at),
        endsAt: hhmm(r.ends_at),
        teacherName: r.teacher_name,
        status: r.status,
        amount: Number(r.amount),
        expiresAt: r.expires_at,
        cancelled: r.cancelled,
        // Where a postponed class was before.
        movedFrom: r.moved_from_day ? {
          day: r.moved_from_day,
          startsAt: hhmm(r.moved_from_starts_at),
          endsAt: hhmm(r.moved_from_ends_at),
        } : null,
        paid: Number(r.paid),
        // What the academy agreed with them for a cancelled or postponed class.
        agreement: r.agreement_kind ? {
          kind: r.agreement_kind,
          amount: r.agreement_amount === null ? null : Number(r.agreement_amount),
          method: r.agreement_method,
          refundedOn: r.agreement_refunded_on,
        } : null,
      })),
    ),

    /** The teacher's single classes between two dates (at most 62 days apart). */
    listClasses: (from, to) => run(
      (client) => client.rpc('my_single_classes', { p_from: from, p_to: to }),
      (rows) => (rows ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        genreName: r.genre_name,
        day: r.day,
        startsAt: hhmm(r.starts_at),
        endsAt: hhmm(r.ends_at),
        places: r.places,
        signedUp: r.signed_up,
      })),
    ),

    /** Who is signed up to one class: names and whether they did not come. */
    roster: (classId) => run(
      (client) => client.rpc('single_class_roster', { p_class_id: classId }),
      (rows) => (rows ?? []).map((r) => ({ name: r.display_name, absent: r.absent })),
    ),
  };
}

export default createMySingleClassesAdapter;
