/**
 * Everything a screen shows of one plan's attendance (odd/tasks/business-model-d4-attendance S3,
 * S5, S7): its classes with their states, the make-ups used, the absences not yet recovered and the
 * classes a make-up can still take. The admin's person file and the member's account both read it
 * from here, so the two never compute it differently.
 *
 * `plan` `{ firstClass, classCount }` (both null for a full plan); `cycle` `{ startsOn, endsOn,
 * slots }` of the plan's course, or null when unknown; `cancelled` `[{ date, startsAt }]` of that
 * course, with their `id` when the agreements are given; `absences` and `makeups` of this plan only
 * (as the adapter returns them). `agreements` `[{ planId, cancellationId }]` (needs `plan.id`): a
 * cancelled class the plan has no agreement for is passed over while the cycle has room (S6 D1).
 * `postponements` (original key, new date and times, `id`) and this plan's `misses`
 * `[{ postponementId }]` add the moved classes (see `planClassStates`); a postponed class never
 * changes which classes the plan has.
 */
import { skipFor } from '../../catalog/domain/cancellationAgreements';
import { cycleSessions } from '../../catalog/domain/cycles';
import { planClasses } from '../../subscriptions/domain/subscriptions';
import {
  makeupOptions, makeupUsage, planClassStates, unrecoveredAbsences,
} from './courseAttendance';

export default function planAttendance({
  plan, cycle, courseEndsOn = null, holidays, cancelled, absences, makeups, now, agreements = [],
  postponements = [], misses = [],
}) {
  if (!cycle) return null;
  const cycleClasses = cycleSessions({
    cycle, slots: cycle.slots, holidays, courseEndsOn,
  });
  const partial = plan.firstClass !== null && plan.firstClass !== undefined;
  const shape = partial ? { kind: 'partial', from: plan.firstClass, count: plan.classCount } : { kind: 'full' };
  const own = planClasses({
    classes: cycleClasses,
    plan: shape,
    skip: skipFor({ cancellations: cancelled, agreements, planId: plan.id }),
  });
  const ownClasses = own.ok ? own.classes : [];
  const classes = planClassStates({
    classes: ownClasses, absences, makeups, cancelled, postponements, misses, now,
  });
  return {
    cycleClasses,
    classes,
    makeups,
    usage: makeupUsage({ plan: shape, makeups }),
    unrecovered: unrecoveredAbsences({ classStates: classes }),
    options: makeupOptions({
      cycleClasses, planClasses: ownClasses, cancelled, makeups,
    }),
  };
}
