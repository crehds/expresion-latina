/**
 * What the person's file shows about each subscription (S4, S5): the plan in words with the classes
 * it covers (holidays are not classes), the cycle, the state and what is paid. Pure, so the tables
 * only draw it. `ctx` is `{ courses: Map id -> name, cycles: Map id -> cycle with slots and
 * courseId, holidays, now }`, plus `cancellations` `[{ id, courseId, date, startsAt }]` and
 * `agreements` `[{ planId, cancellationId }]` when known: a partial plan's classes shift past them
 * (S6 D1).
 */
import { cycleMonth } from '../../../catalog/domain/monthRows';
import { todayInLima } from '../../../../shared/limaCalendar';
import { skipFor } from '../../../catalog/domain/cancellationAgreements';
import { cycleSessions } from '../../../catalog/domain/cycles';
import { cycleDates, monthLabel } from '../../../catalog/ui/coursesAdminCopy';
import {
  holidaysOnClassDays, paymentTotals, planClasses, subscriptionState,
} from '../../../subscriptions/domain/subscriptions';
import {
  classesText, cycleRange, dayOf, monthName, planText, scheduleText, shortDate,
} from '../../../subscriptions/ui/person/personCopy';
import openDiscounts from '../../../subscriptions/domain/openDiscounts';
import { ORIGIN_LABEL, formatSoles } from '../../../subscriptions/ui/subscriptionsCopy';

const isPartial = (plan) => Boolean(plan.firstClass);
// A closed cycle writes its year once; an open one keeps the catalog's wording.
const datesOf = (cycle) => (cycle.endsOn ? cycleRange(cycle) : cycleDates(cycle));
const soles = (cents) => formatSoles(cents / 100);

function classesLine(plan, cycle, holidays, { cancellations = [], agreements = [] } = {}) {
  const slots = cycle.slots ?? [];
  const classes = cycleSessions({ cycle, slots, holidays });
  const covered = planClasses({
    classes,
    plan: { kind: 'partial', from: plan.firstClass, count: plan.classCount },
    skip: skipFor({
      cancellations: cancellations.filter((c) => c.courseId === plan.courseId),
      agreements,
      planId: plan.id,
    }),
  });
  if (!covered.ok) return null;
  const dates = [...new Set(covered.classes.map((c) => c.date))];
  const held = holidaysOnClassDays({ cycle, slots, holidays })
    .filter((h) => h.day > dates[0] && h.day < dates[dates.length - 1]).map((h) => dayOf(h.day));
  if (!held.length) return classesText(dates);
  const noun = held.length > 1 ? 'son feriados' : 'es feriado';
  return `${classesText(dates)} (el ${held.join(' y el ')} ${noun})`;
}

function paidLine({ amount, payments, status }) {
  if (!payments.length) return 'Sin pago registrado';
  const { paidCents, remainingCents, extraCents } = paymentTotals({ amount, payments });
  if (extraCents > 0) {
    return `Pagada de más · ${soles(paidCents)} de ${formatSoles(amount)} (${soles(extraCents)} de más)`;
  }
  if (remainingCents === 0) return `Pagada · ${soles(paidCents)}`;
  return `${status === 'confirmed' ? 'Pagada' : 'Pagó'} ${soles(paidCents)} de ${formatSoles(amount)} · falta ${soles(remainingCents)}`;
}

/**
 * What a subscription is, as a title: the course, the package, "Paquete personalizado" or the
 * single class by its day (a sign-up expires when its class ends).
 */
export const subjectOf = (sub, ctx) => {
  if (sub.origin === 'course') return ctx.courses.get(sub.plans[0]?.courseId) ?? ORIGIN_LABEL.course;
  if (sub.origin === 'compensation') return ORIGIN_LABEL.compensation;
  if (sub.origin === 'single') return `${ORIGIN_LABEL.single} del ${shortDate(todayInLima(new Date(sub.expiresAt)))}`;
  return sub.origin === 'package' ? (sub.packageName ?? ORIGIN_LABEL.package) : ORIGIN_LABEL.custom;
};

/** "Salsa · Principiantes, diciembre, parcial de 4 clases". */
export function paidFor(sub, ctx) {
  if (sub.origin === 'single') return subjectOf(sub, ctx);
  const first = ctx.cycles.get(sub.plans[0]?.cycleId);
  const partial = sub.plans.find(isPartial);
  const how = partial ? `parcial de ${partial.classCount} clases` : 'completo';
  return [subjectOf(sub, ctx), first && monthName(`${cycleMonth(first)}-01`), how].filter(Boolean).join(', ');
}

export function describeSubscription(sub, ctx) {
  const names = sub.plans.map((p) => ctx.courses.get(p.courseId)).filter(Boolean);
  const web = sub.source === 'web';
  const state = subscriptionState({ status: sub.status, expiresAt: sub.expiresAt, now: ctx.now });
  let origin = ORIGIN_LABEL.course;
  const schedule = scheduleText(ctx.cycles.get(sub.plans[0]?.cycleId)?.slots);
  if (schedule) origin = `${origin} · ${schedule}`;
  if (sub.origin === 'package') origin = `${ORIGIN_LABEL.package} · ${web ? 'solicitud hecha en la web' : names.join(' y ')}`;
  if (sub.origin === 'custom') origin = names.join(' y ');
  if (sub.origin === 'single') origin = ORIGIN_LABEL.single;
  if (sub.origin === 'compensation') origin = `${ORIGIN_LABEL.compensation} · ${names.join(' y ')}`;
  return {
    id: sub.id,
    name: subjectOf(sub, ctx),
    origin,
    state,
    since: sub.status === 'pending' ? `desde el ${shortDate(todayInLima(new Date(sub.createdAt)))}` : null,
    plans: sub.plans.map((plan) => {
      const cycle = ctx.cycles.get(plan.cycleId);
      return {
        id: plan.id,
        course: ctx.courses.get(plan.courseId) ?? '',
        text: planText(plan),
        classes: isPartial(plan) && cycle ? classesLine(plan, cycle, ctx.holidays, ctx) : null,
        cycle: cycle ? monthLabel(cycleMonth(cycle)) : '',
        dates: cycle ? datesOf(cycle) : '',
      };
    }),
    paid: paidLine(sub),
    unpaid: !sub.payments.length,
    remaining: paymentTotals({ amount: sub.amount, payments: sub.payments }).remainingCents ?? 0,
    canPay: sub.status === 'confirmed',
    reviewable: sub.status === 'pending' && web,
  };
}

/**
 * Every payment of every subscription, newest first (a tie keeps the subscriptions' order), and a
 * "Devolución" line (`refund: true`, `paidOn` its date) for each refund agreement of their plans
 * (D5). A refund never changes what the subscription says it paid.
 */
export function paymentRows(subscriptions, ctx) {
  const refunds = (ctx.agreements ?? []).filter((a) => a.kind === 'refund').flatMap((a) => {
    const sub = subscriptions.find((s) => (a.signupId
      ? s.id === a.signupId : s.plans.some((p) => p.id === a.planId)));
    return sub ? [{
      id: a.id,
      refund: true,
      amount: a.amount,
      method: a.method,
      paidOn: a.refundedOn,
      what: `Devolución · ${paidFor(sub, ctx)}`,
    }] : [];
  });
  return subscriptions
    .flatMap((sub) => sub.payments.map((p) => ({ ...p, what: paidFor(sub, ctx) })))
    .concat(refunds)
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
}

export { openDiscounts };

/**
 * The courses a new subscription can still sell, by name: those with a closed cycle that has not
 * ended (`today` is an ISO date). Courses sharing a name are told apart by their days and hours.
 * `named` comes from `namedCourses`; the result is `[{ id, name }]`.
 */
export function sellableCourses(named, today) {
  const open = named
    .map((course) => ({
      course, cycle: course.cycles.find((c) => c.endsOn && c.endsOn >= today),
    }))
    .filter(({ cycle }) => cycle);
  const count = (name) => open.filter(({ course }) => course.name === name).length;
  return open
    .map(({ course, cycle }) => {
      const schedule = scheduleText(cycle.slots);
      return {
        id: course.id,
        name: count(course.name) > 1 && schedule ? `${course.name} · ${schedule}` : course.name,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
