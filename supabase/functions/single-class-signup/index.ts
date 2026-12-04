// The public door of a single-class sign-up (odd/tasks/business-model-d5-single-classes D1): checks
// the hidden field, has Cloudflare verify the Turnstile token, and only then calls
// public.web_sign_up_single_class with the service role (that function is granted to nobody else).
// Answers { result } with 200: ok, full, not_found, rate_limited, verification_failed or invalid.
// Anything unexpected answers 500 with no detail. The rules live in logic.js (tested by Vitest).
import { handleRequest } from './logic.js';

Deno.serve((req: Request) => handleRequest(req, { env: Deno.env, fetch }));
