/**
 * What the two subscription adapters share: the way a subscription is read with its plans and
 * payments (through RLS: a member gets their own, an admin all), the packages, and a request
 * runner that keeps the numbers of a lock refusal.
 *
 * A refusal carries a code and nothing of the error, as everywhere. The one exception is the lock
 * of a sold cycle or course (23503, mapped to IN_USE as for every adapter): the database puts the
 * counts in the error's DETAIL as JSON and the screens say them ("Tiene N suscripciones
 * confirmadas"), so the result also carries `detail`, only the whole-number counts of
 * `{ confirmed, pending }` (a cycle), `{ subscriptions }` (a course) or `{ packages }` (a course in
 * packages). No detail when the error has none.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';

const DETAIL_KEYS = ['confirmed', 'pending', 'subscriptions', 'packages'];

/** The counts a lock refusal (a PostgREST error with a JSON `details`) carries, or null. */
export function lockDetail(error) {
  if (error?.code !== '23503' || typeof error.details !== 'string') return null;
  try {
    const parsed = JSON.parse(error.details);
    const found = DETAIL_KEYS.filter((key) => Number.isInteger(parsed?.[key]));
    return found.length ? Object.fromEntries(found.map((key) => [key, parsed[key]])) : null;
  } catch {
    return null;
  }
}

/** The shared request runner, whose failures also carry `detail` when `lockDetail` finds one. */
export function createDetailedRunner(getClient) {
  const run = createRequestRunner(getClient);
  return async (call, read) => {
    let failure = null;
    const result = await run(async (client) => {
      const answer = await call(client);
      failure = answer.error ?? null;
      return answer;
    }, read);
    const detail = result.ok ? null : lockDetail(failure);
    return detail ? { ...result, detail } : result;
  };
}

export const money = (value) => (value === null || value === undefined ? null : Number(value));

export const SUBSCRIPTION_COLUMNS = 'id, person_id, origin, package_id, source, status, amount, '
  + 'created_at, decided_at, rejection_reason, expires_at, packages(name), '
  + 'subscription_plans(id, course_id, cycle_id, first_class, class_count), '
  + 'subscription_payments(id, amount, method, paid_on)';

export const toSubscription = (r) => ({
  id: r.id,
  personId: r.person_id,
  origin: r.origin,
  packageId: r.package_id,
  packageName: r.packages?.name ?? null,
  source: r.source,
  status: r.status,
  amount: money(r.amount),
  createdAt: r.created_at,
  decidedAt: r.decided_at,
  rejectionReason: r.rejection_reason,
  expiresAt: r.expires_at,
  plans: (r.subscription_plans ?? []).map((p) => ({
    id: p.id,
    courseId: p.course_id,
    cycleId: p.cycle_id,
    firstClass: p.first_class,
    classCount: p.class_count,
  })),
  payments: (r.subscription_payments ?? [])
    .map((p) => ({
      id: p.id, amount: money(p.amount), method: p.method, paidOn: p.paid_on,
    }))
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn)),
});

/** Subscriptions with plans and payments, newest first; `personId` limits them to one person. */
export const readSubscriptions = (run, personId) => run(
  (client) => {
    const query = client.from('subscriptions').select(SUBSCRIPTION_COLUMNS);
    return (personId ? query.eq('person_id', personId) : query)
      .order('created_at', { ascending: false });
  },
  (rows) => (rows ?? []).map(toSubscription),
);

/** The packages (anon reads them) with their course ids, by name. */
export const readPackages = (run) => run(
  (client) => client
    .from('packages')
    .select('id, name, monthly_price, package_courses(course_id)')
    .order('name'),
  (rows) => (rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    monthlyPrice: money(r.monthly_price),
    courseIds: (r.package_courses ?? []).map((c) => c.course_id),
  })),
);
