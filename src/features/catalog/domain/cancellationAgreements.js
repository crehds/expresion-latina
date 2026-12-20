/**
 * Who a cancelled class of an academy course affects and where each one stands (odd/tasks/
 * cancellation-agreements S6 D1-D2). A partial plan with room shifts by itself (`planClasses` with
 * its `skip`); every other affected plan needs an agreement the admin records.
 *
 * Shapes: cancellation `{ id?, courseId, date, startsAt }` (no `id`: the preview of a cancel that
 * does not exist yet); cycle `{ id, startsOn, endsOn, slots }`; agreement `{ planId,
 * cancellationId, kind }`; subscription `{ personName, plans: [{ id, courseId, cycleId,
 * firstClass, classCount }] }` (the confirmed ones).
 */
import { planClasses } from '../../subscriptions/domain/subscriptions';
import { cycleSessions } from './cycles';

const keyOf = (c) => `${c.date} ${c.startsAt}`;
const ORDER = { pending: 0, agreed: 1, shifted: 2 };

/** The cancelled classes a plan passes over: those it has no agreement for. */
export const skipFor = ({ cancellations, agreements, planId }) => cancellations
  .filter((c) => !agreements.some((a) => a.planId === planId && a.cancellationId === c.id))
  .map(({ date, startsAt }) => ({ date, startsAt }));

/**
 * The plans this cancellation affects, as `[{ planId, personName, state, lastDate, agreement }]`
 * with state 'pending' (needs an agreement), 'agreed' or 'shifted' (`lastDate` is where the plan
 * now ends). Pending first, then agreed, then shifted; by name inside each group.
 * `cancellations` are all of the course's, with ids; `courseEndsOn` as `planAttendance` takes it.
 */
export function affectedPlans({
  cancellation, cycles, holidays, cancellations, agreements, subscriptions, courseEndsOn = null,
}) {
  const known = cancellations.some((c) => keyOf(c) === keyOf(cancellation));
  const all = known ? cancellations : [...cancellations, cancellation];
  return subscriptions
    .flatMap((sub) => sub.plans.map((plan) => ({ sub, plan })))
    .filter(({ plan }) => plan.courseId === cancellation.courseId)
    .flatMap(({ sub, plan }) => {
      const cycle = cycles.find((c) => c.id === plan.cycleId);
      if (!cycle) return [];
      const classes = cycleSessions({
        cycle, slots: cycle.slots, holidays, courseEndsOn,
      });
      if (!classes.some((c) => keyOf(c) === keyOf(cancellation))) return [];
      const partial = plan.firstClass !== null && plan.firstClass !== undefined;
      const covered = planClasses({
        classes,
        plan: partial ? { kind: 'partial', from: plan.firstClass, count: plan.classCount } : { kind: 'full' },
        skip: skipFor({ cancellations: all, agreements, planId: plan.id }),
      });
      if (!covered.ok) return [];
      const agreement = agreements.find((a) => a.planId === plan.id
        && cancellation.id !== undefined && a.cancellationId === cancellation.id);
      const own = covered.classes;
      const holds = own.some((c) => keyOf(c) === keyOf(cancellation));
      const last = own[own.length - 1];
      // A class before the plan's first class is not the plan's.
      const first = classes.find((c) => c.date === plan.firstClass) ?? own[0];
      const inside = keyOf(cancellation) >= keyOf(first) && keyOf(cancellation) < keyOf(last);
      let state = 'pending';
      if (agreement) state = 'agreed';
      else if (!holds) state = 'shifted';
      if (state === 'shifted' && !inside) return [];
      return [{
        planId: plan.id,
        personName: sub.personName,
        state,
        lastDate: state === 'shifted' ? last.date : null,
        agreement: agreement ?? null,
      }];
    })
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.personName.localeCompare(b.personName));
}

/** How many plans still need an agreement for this cancellation ("Por registrar"). */
export const pendingCount = (input) => affectedPlans(input).filter((a) => a.state === 'pending').length;
