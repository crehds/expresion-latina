/**
 * The signed-in member's subscriptions (odd/tasks/business-model-d3-people S7, S8, S11): read
 * their own with plans and payments, ask for a course or a package on the web (pending until the
 * academy confirms), and cancel a pending request. The database picks the cycle (the web offers
 * the full cycle only) and the price.
 *
 * Result codes of a request: FORBIDDEN (not signed in); NOT_FOUND (no person, or nothing is
 * offered: the offer is gone); DUPLICATE (the person already holds that cycle, pending or
 * confirmed); INVALID (the cycle has no price). Of a cancel: NOT_FOUND (not the caller's),
 * EXPIRED (the cycle is over), INVALID (not pending any more).
 */
import {
  createDetailedRunner, readPackages, readSubscriptions,
} from './subscriptionRows';

export function createMySubscriptionsAdapter(getClient) {
  const run = createDetailedRunner(getClient);
  const created = (id) => ({ id });

  return {
    /** The person's subscriptions (`personId` is the member's own person: the filter is needed). */
    list: (personId) => readSubscriptions(run, personId),

    /** The packages, readable without signing in. */
    listPackages: () => readPackages(run),

    /** Asks for the full cycle the web offers of a course; returns `{ id }`. */
    requestCourse: (courseId) => run(
      (client) => client.rpc('request_course_subscription', { p_course_id: courseId }),
      created,
    ),

    /** Asks for the full month a package is offered in; returns `{ id }`. */
    requestPackage: (packageId) => run(
      (client) => client.rpc('request_package_subscription', { p_package_id: packageId }),
      created,
    ),

    /** Cancels the caller's own pending request. */
    cancel: (subscriptionId) => run(
      (client) => client.rpc('cancel_my_subscription', { p_id: subscriptionId }),
      () => null,
    ),
  };
}

export default createMySubscriptionsAdapter;
