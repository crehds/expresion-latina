/**
 * The administrator's door to packages, subscriptions and payments
 * (odd/tasks/business-model-d3-people S5, S6, S8, S9). The database is the authority: it refuses
 * anyone who is not an admin (FORBIDDEN) and the sold cycles and courses are locked there.
 *
 * Codes: 42501 FORBIDDEN; P0002 NOT_FOUND (an unknown id); 22023 INVALID (a bad value, or a payment
 * incomplete); 23514 INVALID (not pending, an open cycle, a first class that is not a class, too
 * many classes) except EXPIRED (a pending request whose cycle is over); 23505 DUPLICATE (two plans
 * of one course); 23503 IN_USE with `detail` when a package has subscriptions (no detail) and
 * INVALID when a package names an unknown course.
 */
import { RESULT_CODES, fail } from '../../../shared/backend/resultCodes';
import {
  createDetailedRunner, money, readPackages, readSubscriptions,
} from './subscriptionRows';

const toPlans = (plans) => (plans ?? []).map((p) => ({
  cycle_id: p.cycleId,
  first_class: p.firstClass ?? null,
  class_count: p.classCount ?? null,
}));

const paymentArgs = (payment) => ({
  p_payment_amount: payment?.amount ?? null,
  p_payment_method: payment?.method ?? null,
  p_paid_on: payment?.paidOn ?? null,
});

export function createSubscriptionsAdminAdapter(getClient) {
  const run = createDetailedRunner(getClient);
  const idOf = (answer) => ({ id: answer });
  const done = () => null;

  return {
    /** The packages with their course ids. */
    listPackages: () => readPackages(run),

    /** Creates (no `id`) or edits a package of two or more courses; returns `{ id }`. */
    savePackage: ({
      id, name, monthlyPrice, courseIds,
    }) => run(
      (client) => client.rpc('admin_save_package', {
        p_id: id ?? null,
        p_name: name ?? null,
        p_monthly_price: monthlyPrice ?? null,
        p_course_ids: courseIds ?? [],
      }),
      idOf,
    ).then((r) => (!r.ok && r.code === RESULT_CODES.IN_USE ? fail(RESULT_CODES.INVALID) : r)),

    /** IN_USE when the package has subscriptions. */
    deletePackage: (id) => run((client) => client.rpc('admin_delete_package', { p_id: id }), done),

    /**
     * An admin's subscription, confirmed at once. `origin` 'course' | 'package' | 'custom';
     * `plans` `[{ cycleId, firstClass, classCount }]` (both of a partial's values, or neither for a
     * full plan); `amount` null takes the full plans' price; `payment` `{ amount, method, paidOn }`
     * is optional. Returns `{ id }`.
     */
    create: ({
      personId, origin, packageId, plans, amount, payment,
    }) => run(
      (client) => client.rpc('admin_create_subscription', {
        p_person_id: personId,
        p_origin: origin,
        p_package_id: packageId ?? null,
        p_plans: toPlans(plans),
        p_amount: amount ?? null,
        ...paymentArgs(payment),
      }),
      idOf,
    ),

    /**
     * Confirms a pending request with its first payment `{ amount, method, paidOn }`. `amount` and
     * `plans` (as in `create`) adjust what was requested.
     */
    confirm: ({
      id, payment, amount, plans,
    }) => run(
      (client) => client.rpc('admin_confirm_subscription', {
        p_id: id,
        ...paymentArgs(payment),
        p_amount: amount ?? null,
        p_plans: plans ? toPlans(plans) : null,
      }),
      done,
    ),

    /** Rejects a pending request; the reason is optional (up to 500 characters). */
    reject: (id, reason) => run(
      (client) => client.rpc('admin_reject_subscription', { p_id: id, p_reason: reason || null }),
      done,
    ),

    /** A payment on a confirmed subscription; returns `{ id }`. INVALID if not confirmed. */
    recordPayment: ({
      subscriptionId, amount, method, paidOn,
    }) => run(
      (client) => client.rpc('admin_record_payment', {
        p_subscription_id: subscriptionId,
        p_amount: amount,
        p_method: method,
        p_paid_on: paidOn,
      }),
      idOf,
    ),

    /**
     * Every subscription (newest first), with the person's name and what was paid; `status` and
     * `personId` filter. A single-class sign-up (origin 'single') carries its class name, day and
     * times, and every row says whether the person is a possible duplicate. It has no plans and
     * no `expiresAt`: `listDetails` has them.
     */
    list: ({ status, personId } = {}) => run(
      (client) => client.rpc('admin_list_subscriptions', {
        p_status: status ?? null, p_person_id: personId ?? null,
      }),
      (rows) => (rows ?? []).map((r) => ({
        id: r.id,
        personId: r.person_id,
        personFullName: r.person_full_name,
        origin: r.origin,
        packageId: r.package_id,
        packageName: r.package_name,
        source: r.source,
        status: r.status,
        amount: money(r.amount),
        paidTotal: money(r.paid_total),
        createdAt: r.created_at,
        decidedAt: r.decided_at,
        rejectionReason: r.rejection_reason,
        singleClassName: r.single_class_name ?? null,
        singleClassDay: r.single_class_day ?? null,
        singleClassStartsAt: r.single_class_starts_at ?? null,
        singleClassEndsAt: r.single_class_ends_at ?? null,
        possibleDuplicate: Boolean(r.possible_duplicate),
        hasAccount: Boolean(r.has_account),
      })),
    ),

    /** Subscriptions with plans, payments and `expiresAt`, newest first; `personId` limits them. */
    listDetails: ({ personId } = {}) => readSubscriptions(run, personId),
  };
}

export default createSubscriptionsAdminAdapter;
