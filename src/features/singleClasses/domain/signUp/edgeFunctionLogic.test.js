import {
  clientIp, handleRequest, isVerified, parseSignUp, resultOfRpc, rpcArguments,
} from '../../../../../supabase/functions/single-class-signup/logic';

const CLASS_ID = '0b0e2c4a-5c1e-4d57-9a47-6a5a3c2d9f10';
const body = (extra = {}) => ({
  classId: CLASS_ID,
  firstName: 'Marcela',
  lastName: 'Rojas',
  phone: '+51 999 888 777',
  email: 'marcela@example.test',
  marketing: false,
  privacyVersion: '2026-12-04',
  termsVersion: '2026-12-04',
  website: '',
  token: 'XXXX.DUMMY.TOKEN.XXXX',
  ...extra,
});

describe('parseSignUp', () => {
  it('reads a form body and tells a bot from a person by the hidden field', () => {
    expect(parseSignUp(body())).toMatchObject({ classId: CLASS_ID, bot: false, marketing: false });
    expect(parseSignUp(body({ website: 'http://spam.example' })).bot).toBe(true);
  });

  it('turns a missing phone or email into null', () => {
    const parsed = parseSignUp(body({ phone: undefined, email: null }));
    expect(parsed.phone).toBeNull();
    expect(parsed.email).toBeNull();
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a class id that is not a uuid', body({ classId: 'abc' })],
    ['no token', body({ token: undefined })],
    ['an empty token', body({ token: '' })],
    ['a marketing that is not a boolean', body({ marketing: 'yes' })],
    ['a huge name', body({ firstName: 'a'.repeat(201) })],
    ['a phone that is a number', body({ phone: 999888777 })],
    ['a website that is not text', body({ website: 5 })],
    ['an oversized token', body({ token: 't'.repeat(2049) })],
    ['an oversized email', body({ email: 'e'.repeat(321) })],
  ])('refuses %s', (_, value) => {
    expect(parseSignUp(value)).toBeNull();
  });
});

describe('parseSignUp, at the limits', () => {
  it('accepts 200-character names, a 2048-character token and a 320-character email', () => {
    const parsed = parseSignUp(body({
      firstName: 'a'.repeat(200), lastName: 'b'.repeat(200), token: 't'.repeat(2048), email: 'e'.repeat(320),
    }));
    expect(parsed).not.toBeNull();
    expect(parsed.token).toHaveLength(2048);
  });
});

describe('clientIp', () => {
  it('prefers cf-connecting-ip, then the first x-forwarded-for hop', () => {
    expect(clientIp(new Headers({ 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.2.3.4');
    expect(clientIp(new Headers({ 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }))).toBe('9.9.9.9');
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe('rpcArguments', () => {
  it('names the parameters of web_sign_up_single_class', () => {
    expect(rpcArguments(parseSignUp(body({ marketing: true })))).toEqual({
      p_class_id: CLASS_ID,
      p_first_name: 'Marcela',
      p_last_name: 'Rojas',
      p_phone: '+51 999 888 777',
      p_email: 'marcela@example.test',
      p_marketing: true,
      p_privacy_version: '2026-12-04',
      p_terms_version: '2026-12-04',
    });
  });
});

describe('resultOfRpc', () => {
  it.each(['ok', 'full', 'not_found', 'rate_limited'])('passes %s through', (answer) => {
    expect(resultOfRpc(200, answer)).toBe(answer);
  });

  it('answers invalid for a 22023 and nothing else for any other failure', () => {
    expect(resultOfRpc(400, { code: '22023', message: 'private detail' })).toBe('invalid');
    expect(resultOfRpc(500, { code: 'XX000' })).toBeNull();
    expect(resultOfRpc(200, 'something new')).toBeNull();
    expect(resultOfRpc(401, null)).toBeNull();
  });
});

describe('isVerified', () => {
  const answer = { success: true, hostname: 'expresion-latina.vercel.app' };

  it('needs success, and ignores the hostname while none is expected', () => {
    expect(isVerified(answer, undefined)).toBe(true);
    expect(isVerified(answer, '')).toBe(true);
    expect(isVerified({ success: false }, undefined)).toBe(false);
    expect(isVerified(null, undefined)).toBe(false);
  });

  it('also needs the expected hostname when one is set', () => {
    expect(isVerified(answer, 'expresion-latina.vercel.app')).toBe(true);
    expect(isVerified(answer, 'evil.example')).toBe(false);
    expect(isVerified({ success: true }, 'expresion-latina.vercel.app')).toBe(false);
    expect(isVerified({ success: false, hostname: 'expresion-latina.vercel.app' }, 'expresion-latina.vercel.app')).toBe(false);
  });
});

describe('handleRequest', () => {
  const ENV = {
    TURNSTILE_SECRET_KEY: 'secret',
    SUPABASE_URL: 'http://db.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service',
  };
  const post = (payload, method = 'POST') => new Request('http://fn.test/', {
    method,
    headers: { 'cf-connecting-ip': '1.2.3.4' },
    ...(method === 'POST' ? { body: typeof payload === 'string' ? payload : JSON.stringify(payload) } : {}),
  });
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
  // `answers`: the replies of Siteverify and of the RPC, in order; an Error is thrown.
  const run = async (request, { env = ENV, answers = [] } = {}) => {
    const queue = [...answers];
    const fetch = vi.fn(async () => {
      const next = queue.shift();
      if (next instanceof Error) throw next;
      return next;
    });
    const response = await handleRequest(request, { env: { get: (name) => env[name] }, fetch });
    return { response, fetch, body: await response.json().catch(() => null) };
  };
  const PASS = () => json({ success: true });

  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => vi.restoreAllMocks());

  it('answers the preflight with 204 and CORS headers, and any other method with 405', async () => {
    const options = await run(post(null, 'OPTIONS'));
    expect(options.response.status).toBe(204);
    expect(options.response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect((await run(post(null, 'GET'))).response.status).toBe(405);
  });

  it.each([['not json', 'not json'], ['a bad class id', body({ classId: 'abc' })]])(
    'answers invalid for a malformed body (%s) without calling anyone',
    async (_, bad) => {
      const { response, fetch, body: answer } = await run(post(bad));
      expect(response.status).toBe(200);
      expect(answer).toEqual({ result: 'invalid' });
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('tells a bot ok without calling anyone', async () => {
    const { body: answer, fetch } = await run(post(body({ website: 'x' })));
    expect(answer).toEqual({ result: 'ok' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('verifies the token with the secret and the visitor address, then calls the RPC with the service role', async () => {
    const { body: answer, fetch } = await run(post(body()), { answers: [PASS(), json('ok')] });
    expect(answer).toEqual({ result: 'ok' });
    const [siteverify, rpc] = fetch.mock.calls;
    expect(siteverify[0]).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(siteverify[1].body.get('secret')).toBe('secret');
    expect(siteverify[1].body.get('response')).toBe('XXXX.DUMMY.TOKEN.XXXX');
    expect(siteverify[1].body.get('remoteip')).toBe('1.2.3.4');
    expect(siteverify[1].signal).toBeInstanceOf(AbortSignal);
    expect(rpc[0]).toBe('http://db.test/rest/v1/rpc/web_sign_up_single_class');
    expect(rpc[1].headers.Authorization).toBe('Bearer service');
    expect(rpc[1].signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(rpc[1].body).p_first_name).toBe('Marcela');
  });

  it('passes full on and maps a 22023 to invalid', async () => {
    expect((await run(post(body()), { answers: [PASS(), json('full')] })).body).toEqual({ result: 'full' });
    const refused = await run(post(body()), { answers: [PASS(), json({ code: '22023' }, 400)] });
    expect(refused.response.status).toBe(200);
    expect(refused.body).toEqual({ result: 'invalid' });
  });

  it('answers verification_failed and never calls the RPC when Cloudflare refuses, or the hostname differs', async () => {
    const refused = await run(post(body()), { answers: [json({ success: false })] });
    expect(refused.body).toEqual({ result: 'verification_failed' });
    expect(refused.fetch).toHaveBeenCalledTimes(1);
    const hostname = await run(post(body()), {
      env: { ...ENV, TURNSTILE_HOSTNAME: 'site.test' },
      answers: [json({ success: true, hostname: 'evil.test' })],
    });
    expect(hostname.body).toEqual({ result: 'verification_failed' });
    expect(hostname.fetch).toHaveBeenCalledTimes(1);
  });

  it('answers 500 unavailable, logging the cause, when Siteverify answers non-ok', async () => {
    const { response, body: answer } = await run(post(body()), { answers: [json({}, 503)] });
    expect(response.status).toBe(500);
    expect(answer).toEqual({ error: 'unavailable' });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('503'));
  });

  it.each(['TURNSTILE_SECRET_KEY', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].flatMap(
    (name) => [[name, undefined], [name, '']],
  ))(
    'answers 500 unavailable and names %s in the log when it is missing or empty (%s)',
    async (name, value) => {
      const { response, body: answer, fetch } = await run(post(body()), {
        env: { ...ENV, [name]: value }, answers: [PASS(), json('ok')],
      });
      expect(response.status).toBe(500);
      expect(answer).toEqual({ error: 'unavailable' });
      expect(fetch).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining(name));
    },
  );

  it('answers 500 unavailable when a call times out or fails, logging only the error name and message', async () => {
    const timeout = Object.assign(new Error('The operation timed out.'), { name: 'TimeoutError' });
    const first = await run(post(body()), { answers: [timeout] });
    expect(first.response.status).toBe(500);
    expect(first.body).toEqual({ error: 'unavailable' });
    const second = await run(post(body()), { answers: [PASS(), new TypeError('fetch failed')] });
    expect(second.response.status).toBe(500);
    const logged = console.error.mock.calls.flat().join(' ');
    expect(logged).toContain('TimeoutError');
    expect(logged).toContain('fetch failed');
    expect(logged).not.toMatch(/Marcela|marcela@|XXXX\.DUMMY|secret|service/);
  });

  it('answers 500 for an RPC answer it does not know, logging the status and code but no data', async () => {
    const { response, body: answer } = await run(post(body()), {
      answers: [PASS(), json({ code: 'XX000', message: 'Marcela Rojas' }, 500)],
    });
    expect(response.status).toBe(500);
    expect(answer).toEqual({ error: 'unavailable' });
    const logged = console.error.mock.calls.flat().join(' ');
    expect(logged).toContain('500');
    expect(logged).toContain('XX000');
    expect(logged).not.toContain('Marcela');
  });
});
