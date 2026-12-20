/**
 * The open discounts (not yet used) of the plans in `subscriptions` (one person's rows):
 * `[{ id, courseId, amount, date }]`, oldest first as `agreements` come, `date` being the
 * cancelled class's (`cancellations` `[{ id, date }]`). A discount is for the next subscription to
 * that course (odd/tasks/cancellation-agreements D5).
 */
export default function openDiscounts(subscriptions, { agreements = [], cancellations = [] }) {
  const plans = new Map(subscriptions.flatMap((s) => (s.plans ?? []).map((p) => [p.id, p])));
  return agreements
    .filter((a) => a.kind === 'discount' && !a.discountUsedBy && plans.has(a.planId))
    .map((a) => ({
      id: a.id,
      courseId: plans.get(a.planId).courseId,
      amount: a.amount,
      date: cancellations.find((c) => c.id === a.cancellationId)?.date ?? null,
    }));
}
