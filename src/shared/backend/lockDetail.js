/**
 * The counts a lock refusal carries, shared by the subscriptions and the catalog adapters: the
 * database refuses with 23503 (IN_USE) and puts the counts in DETAIL as JSON.
 * `createDetailedRunner` is the request runner whose failures also carry `detail` when
 * `lockDetail` finds one.
 */
import { createRequestRunner } from './requestRunner';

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
