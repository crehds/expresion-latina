/**
 * What Inscripciones shows of a subscription: the list row merged with its plans and expiry
 * (`list` has neither; `listDetails` has both), its shown state, and what was asked in words.
 */
import { cycleMonth } from '../../../catalog/domain/monthRows';
import { cycleSessions } from '../../../catalog/domain/cycles';
import { monthLabel } from '../../../catalog/ui/coursesAdminCopy';
import { subscriptionState } from '../../domain/subscriptions';
import { ORIGIN_LABEL } from '../subscriptionsCopy';
import { planSummary } from './adminCopy';

/** The list rows with `plans`, `payments`, `expiresAt` and `state` (expired is computed). */
export function mergeSubscriptions(list, details, now) {
  const byId = new Map(details.map((d) => [d.id, d]));
  return list.map((row) => {
    const more = byId.get(row.id);
    const expiresAt = more?.expiresAt ?? null;
    return {
      ...row,
      plans: more?.plans ?? [],
      payments: more?.payments ?? [],
      expiresAt,
      state: subscriptionState({ status: row.status, expiresAt, now }),
    };
  });
}

const planOf = (plan, courses, holidays, named) => {
  const course = courses.find((c) => c.id === plan.courseId);
  const cycle = course?.cycles.find((c) => c.id === plan.cycleId);
  if (!cycle) return null;
  const count = plan.classCount
    ?? cycleSessions({
      cycle, slots: cycle.slots, holidays, courseEndsOn: course.endsOn,
    }).length;
  const summary = planSummary({
    partial: Boolean(plan.firstClass),
    count,
    month: monthLabel(cycleMonth(cycle)).toLowerCase(),
  });
  return named ? `${course.name}: ${summary}` : summary;
};

/** `{ title, plan }`: "Bachata · Intermedio" and "Completo · 9 clases, diciembre". */
export function askedOf(row, courses, holidays) {
  const first = courses.find((c) => c.id === row.plans[0]?.courseId);
  const titles = {
    course: first?.name ?? ORIGIN_LABEL.course,
    package: `${ORIGIN_LABEL.package} ${row.packageName ?? ''}`.trim(),
    custom: ORIGIN_LABEL.custom,
    compensation: ORIGIN_LABEL.compensation,
  };
  const plans = [...new Set(row.plans.map((p) => planOf(p, courses, holidays, row.origin !== 'course')).filter(Boolean))];
  return { title: titles[row.origin] ?? ORIGIN_LABEL.course, plan: plans.join(' · ') };
}
