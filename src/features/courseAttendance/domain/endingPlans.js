/**
 * Who is about to finish their plan in one class (odd/tasks/business-model-d4-attendance S13): the
 * enrolled people whose plan for the course has this class as its last or second-to-last. The
 * plan's classes are computed as `planAttendance` does (the cycle's sessions less holidays, cut
 * to the plan).
 *
 * `cancellations` `[{ id, date, startsAt }]` of the course and `agreements`
 * `[{ planId, cancellationId }]` shift a partial plan past a cancelled class it has no agreement
 * for (S6 D1).
 * `rows` the class roster; `plans` `[{ id, cycleId, firstClass, classCount }]` of the course;
 * `course` `{ endsOn, cycles }`. Returns `[{ row, lastDate, isLast }]` in roster order.
 */
import { skipFor } from '../../catalog/domain/cancellationAgreements';
import { cycleSessions } from '../../catalog/domain/cycles';
import { planClasses } from '../../subscriptions/domain/subscriptions';

export default function endingPlans({
  rows, plans, course, holidays, date, startsAt, cancellations = [], agreements = [],
}) {
  return rows.flatMap((row) => {
    const plan = plans.find((p) => p.id === row.planId);
    const cycle = course?.cycles.find((c) => c.id === plan?.cycleId);
    if (!cycle) return [];
    const partial = plan.firstClass !== null && plan.firstClass !== undefined;
    const own = planClasses({
      classes: cycleSessions({
        cycle, slots: cycle.slots, holidays, courseEndsOn: course.endsOn ?? null,
      }),
      plan: partial ? { kind: 'partial', from: plan.firstClass, count: plan.classCount } : { kind: 'full' },
      skip: skipFor({ cancellations, agreements, planId: plan.id }),
    });
    if (!own.ok) return [];
    const at = own.classes.findIndex((c) => c.date === date && c.startsAt === startsAt);
    const left = own.classes.length - 1 - at;
    if (at < 0 || left > 1) return [];
    return [{ row, lastDate: own.classes[own.classes.length - 1].date, isLast: left === 0 }];
  });
}
