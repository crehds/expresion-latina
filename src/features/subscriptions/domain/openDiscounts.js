/**
 * The open discounts (not yet used) of one person's `subscriptions` rows: `[{ id, courseId,
 * amount, date }]`, oldest first as `agreements` come, `date` being the cancelled class's
 * (`cancellations` `[{ id, date }]`). A discount is for the next subscription to that course
 * (odd/tasks/cancellation-agreements D5); one of a single class (`signupId`) has no course: it is
 * for the next subscription to any.
 */
export default function openDiscounts(subscriptions, { agreements = [], cancellations = [] }) {
  const plans = new Map(subscriptions.flatMap((s) => (s.plans ?? []).map((p) => [p.id, p])));
  const ids = new Set(subscriptions.map((s) => s.id));
  return agreements
    .filter((a) => a.kind === 'discount' && !a.discountUsedBy
      && (a.signupId ? ids.has(a.signupId) : plans.has(a.planId)))
    .map((a) => ({
      id: a.id,
      courseId: plans.get(a.planId)?.courseId ?? null,
      amount: a.amount,
      date: cancellations.find((c) => c.id === a.cancellationId)?.date ?? null,
    }));
}

/** The oldest of `discounts` that a subscription to these courses can use; null when none. */
export const discountFor = (discounts, courseIds) => discounts
  .find((d) => (d.courseId ? courseIds.includes(d.courseId) : courseIds.length > 0)) ?? null;
