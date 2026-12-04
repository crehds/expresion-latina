// The pure rules of the single-class-signup Edge Function: what a request must hold and how the
// answers of Cloudflare and of the database become the answer to the browser. No Deno API here, so
// Vitest tests it from src/features/singleClasses/domain/signUp/edgeFunctionLogic.test.js (Vitest
// only looks inside src/, and deno is not a dependency of the project).

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const RESULTS = ['ok', 'full', 'not_found', 'rate_limited'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const text = (value, max) => typeof value === 'string' && value.length <= max;
const optional = (value, max) => value === undefined || value === null || text(value, max);

/**
 * The body of the request, or null when it is not what the form sends. The database decides what a
 * name or a contact is worth (it answers 22023); this only keeps junk and huge values out.
 * `website` is the hidden field: only bots fill it.
 */
export function parseSignUp(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return null;
  const {
    classId, firstName, lastName, phone, email, marketing,
    privacyVersion, termsVersion, website, token,
  } = body;
  const valid = typeof classId === 'string' && UUID.test(classId)
    && text(firstName, 200) && text(lastName, 200)
    && optional(phone, 60) && optional(email, 320)
    && typeof marketing === 'boolean'
    && text(privacyVersion, 40) && text(termsVersion, 40)
    && optional(website, 1000)
    && text(token, 2048) && token !== '';
  if (!valid) return null;
  return {
    classId,
    firstName,
    lastName,
    phone: phone ?? null,
    email: email ?? null,
    marketing,
    privacyVersion,
    termsVersion,
    bot: typeof website === 'string' && website !== '',
    token,
  };
}

/** The visitor's address as the platform reports it: Cloudflare's header, else the first hop. */
export function clientIp(headers) {
  const direct = headers.get('cf-connecting-ip');
  if (direct) return direct.trim();
  return (headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || null;
}

/** The arguments of public.web_sign_up_single_class. */
export function rpcArguments(signUp) {
  return {
    p_class_id: signUp.classId,
    p_first_name: signUp.firstName,
    p_last_name: signUp.lastName,
    p_phone: signUp.phone,
    p_email: signUp.email,
    p_marketing: signUp.marketing,
    p_privacy_version: signUp.privacyVersion,
    p_terms_version: signUp.termsVersion,
  };
}

/**
 * The answer to the browser for what PostgREST returned (`status`, parsed `body`): the function's
 * text on success, `invalid` for the database's 22023, and null for anything else, which the caller
 * turns into a 500 with no detail.
 */
export function resultOfRpc(status, body) {
  if (status === 200 && RESULTS.includes(body)) return body;
  if (body !== null && typeof body === 'object' && body.code === '22023') return 'invalid';
  return null;
}

/**
 * Whether Siteverify's answer counts: `success`, and, only when `expectedHostname` is set
 * (the env TURNSTILE_HOSTNAME), the hostname the widget ran on must equal it. Unset, the check is
 * off: Cloudflare's test keys answer with a dummy hostname.
 */
export function isVerified(answer, expectedHostname) {
  if (answer === null || typeof answer !== 'object' || answer.success !== true) return false;
  return !expectedHostname || answer.hostname === expectedHostname;
}
