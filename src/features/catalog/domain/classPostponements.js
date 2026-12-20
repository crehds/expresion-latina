/**
 * Pure rules of a postponed class of an academy course (odd/tasks/class-postponements T3):
 * what really clashes with the new slot, and who was marked "Por la postergación".
 */

/**
 * The clashes the database reports for the new slot, without the class itself: moving a class
 * within its own day still shows its original slot, which the move frees.
 */
export const outsideClashes = (rows, { date, startsAt, newDate }) => rows.filter(
  (r) => !(r.kind === 'course' && newDate === date && r.startsAt === startsAt),
);

/**
 * The students marked for a postponement as `[{ planId, personName, state, agreement }]`, state
 * 'pending' (needs an agreement) or 'agreed'; pending first, then by name. `students` are the
 * confirmed ones `{ personName, plans: [{ id }] }`.
 */
export function missRows({
  postponementId, planIds, agreements, students,
}) {
  return planIds
    .flatMap((planId) => {
      const student = students.find((s) => s.plans.some((p) => p.id === planId));
      if (!student) return [];
      const agreement = agreements
        .find((a) => a.planId === planId && a.postponementId === postponementId) ?? null;
      return [{
        planId, personName: student.personName, state: agreement ? 'agreed' : 'pending', agreement,
      }];
    })
    .sort((a, b) => (b.state === 'pending') - (a.state === 'pending')
      || a.personName.localeCompare(b.personName));
}
