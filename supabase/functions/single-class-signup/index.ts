// The public door of a single-class sign-up (odd/tasks/business-model-d5-single-classes D1): checks
// the hidden field, has Cloudflare verify the Turnstile token, and only then calls
// public.web_sign_up_single_class with the service role (that function is granted to nobody else).
// Answers { result } with 200: ok, full, not_found, rate_limited, verification_failed or invalid.
// Anything unexpected answers 500 with no detail.
import {
  CORS_HEADERS, clientIp, isVerified, parseSignUp, resultOfRpc, rpcArguments,
} from './logic.js';

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
});

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  try {
    const signUp = parseSignUp(await req.json().catch(() => null));
    if (!signUp) return reply({ result: 'invalid' });
    // A bot is told it worked and nothing is written.
    if (signUp.bot) return reply({ result: 'ok' });

    const form = new URLSearchParams({
      secret: Deno.env.get('TURNSTILE_SECRET_KEY') ?? '',
      response: signUp.token,
    });
    const ip = clientIp(req.headers);
    if (ip) form.set('remoteip', ip);
    const check = await fetch(SITEVERIFY, { method: 'POST', body: form });
    if (!check.ok) return reply({ error: 'unavailable' }, 500);
    const answer = await check.json();
    if (!isVerified(answer, Deno.env.get('TURNSTILE_HOSTNAME'))) {
      return reply({ result: 'verification_failed' });
    }

    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const rpc = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/web_sign_up_single_class`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(rpcArguments(signUp)),
    });
    const result = resultOfRpc(rpc.status, await rpc.json().catch(() => null));
    return result ? reply({ result }) : reply({ error: 'unavailable' }, 500);
  } catch {
    return reply({ error: 'unavailable' }, 500);
  }
});
