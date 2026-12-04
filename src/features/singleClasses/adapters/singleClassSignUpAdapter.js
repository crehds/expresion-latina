/**
 * Signing up to a single class (odd/tasks/business-model-d5-single-classes S2, S13).
 *
 * `signUpAsGuest` posts the form to the Edge Function `single-class-signup`, which checks the
 * Cloudflare Turnstile token and then writes with the service role. It is a plain fetch, so a
 * visitor never downloads supabase-js. `signUpAsMember` is the signed-in person's own request
 * (`request_single_class`). Both answer `{ ok: true, data: result }` with result `ok`, `full` or
 * `not_found`; a guest may also get `rate_limited`, `verification_failed` or `invalid`. A failure
 * carries a result code and nothing of the answer.
 */
import {
  RESULT_CODES, fail, ok, toResultCode,
} from '../../../shared/backend/resultCodes';
import { createRequestRunner } from '../../../shared/backend/requestRunner';

const GUEST_RESULTS = ['ok', 'full', 'not_found', 'rate_limited', 'verification_failed', 'invalid'];
const MEMBER_RESULTS = ['ok', 'full', 'not_found'];

export function createSingleClassSignUpAdapter(getClient, {
  fetchFn = (...args) => fetch(...args),
  baseUrl = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
} = {}) {
  const run = createRequestRunner(getClient);

  return {
    /** `form` holds classId, firstName, lastName, phone, email, marketing, privacyVersion,
     * termsVersion, website (the hidden field) and token. */
    signUpAsGuest: async (form) => {
      if (!baseUrl) return fail(RESULT_CODES.UNKNOWN);
      try {
        const response = await fetchFn(`${baseUrl}/functions/v1/single-class-signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(key ? { apikey: key } : {}) },
          body: JSON.stringify(form),
        });
        const body = await response.json().catch(() => null);
        if (response.ok && GUEST_RESULTS.includes(body?.result)) return ok(body.result);
        return fail(response.status === 429 ? RESULT_CODES.RATE_LIMITED : RESULT_CODES.UNKNOWN);
      } catch (error) {
        return fail(toResultCode(error));
      }
    },

    signUpAsMember: ({ classId, termsVersion }) => run(
      (client) => client.rpc('request_single_class', {
        p_class_id: classId, p_terms_version: termsVersion,
      }),
      (data) => {
        if (!MEMBER_RESULTS.includes(data)) throw new Error('unexpected answer');
        return data;
      },
    ),
  };
}

export default createSingleClassSignUpAdapter;
