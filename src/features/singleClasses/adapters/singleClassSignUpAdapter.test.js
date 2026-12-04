import { createSingleClassSignUpAdapter } from './singleClassSignUpAdapter';
import fakeClient, { withCode } from '../../subscriptions/adapters/fakeClient.testutil';

const FORM = {
  classId: 'c-1',
  firstName: 'Marcela',
  lastName: 'Rojas',
  phone: '',
  email: 'm@example.test',
  marketing: false,
  privacyVersion: '2026-12-04',
  termsVersion: '2026-12-04',
  website: '',
  token: 't',
};

const guest = (response, extra = {}) => {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    if (response instanceof Error) throw response;
    return response;
  };
  const adapter = createSingleClassSignUpAdapter(async () => ({}), {
    fetchFn, baseUrl: 'http://api.test', key: 'pk', ...extra,
  });
  return { adapter, calls };
};
const json = (body, status = 200) => ({
  ok: status < 300, status, json: async () => body,
});

describe('singleClassSignUpAdapter.signUpAsGuest', () => {
  it('posts the form to the Edge Function with the publishable key', async () => {
    const { adapter, calls } = guest(json({ result: 'ok' }));
    expect(await adapter.signUpAsGuest(FORM)).toEqual({ ok: true, data: 'ok' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://api.test/functions/v1/single-class-signup');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.headers.apikey).toBe('pk');
    expect(JSON.parse(calls[0].init.body)).toEqual(FORM);
  });

  it.each(['full', 'not_found', 'rate_limited', 'verification_failed', 'invalid'])(
    'passes the result %s on',
    async (result) => {
      const { adapter } = guest(json({ result }));
      expect(await adapter.signUpAsGuest(FORM)).toEqual({ ok: true, data: result });
    },
  );

  it('fails with UNKNOWN on a 500, an unknown result or a body that is not JSON', async () => {
    expect(await guest(json({ error: 'x' }, 500)).adapter.signUpAsGuest(FORM)).toEqual({ ok: false, code: 'UNKNOWN' });
    expect(await guest(json({ result: 'weird' })).adapter.signUpAsGuest(FORM)).toEqual({ ok: false, code: 'UNKNOWN' });
    const broken = { ok: true, status: 200, json: async () => { throw new Error('x'); } };
    expect(await guest(broken).adapter.signUpAsGuest(FORM)).toEqual({ ok: false, code: 'UNKNOWN' });
  });

  it('fails with NETWORK when the request cannot be made, carrying nothing of the error', async () => {
    const result = await guest(new TypeError('Failed to fetch')).adapter.signUpAsGuest(FORM);
    expect(result).toEqual({ ok: false, code: 'NETWORK' });
  });

  it('fails with UNKNOWN when no backend is configured', async () => {
    const { adapter, calls } = guest(json({ result: 'ok' }), { baseUrl: '' });
    expect(await adapter.signUpAsGuest(FORM)).toEqual({ ok: false, code: 'UNKNOWN' });
    expect(calls).toHaveLength(0);
  });
});

describe('singleClassSignUpAdapter.signUpAsMember', () => {
  const memberAdapter = (answers) => {
    const fake = fakeClient(answers);
    return { adapter: createSingleClassSignUpAdapter(async () => fake.client), ...fake };
  };

  it('calls request_single_class with the class and the terms version', async () => {
    const { adapter, statements } = memberAdapter([{ data: 'full', error: null }]);
    expect(await adapter.signUpAsMember({ classId: 'c-1', termsVersion: '2026-12-04' }))
      .toEqual({ ok: true, data: 'full' });
    expect(statements).toEqual([{
      rpc: 'request_single_class', args: { p_class_id: 'c-1', p_terms_version: '2026-12-04' },
    }]);
  });

  it('maps a refusal to a code and an unknown answer to UNKNOWN', async () => {
    expect((await memberAdapter([withCode('42501')]).adapter
      .signUpAsMember({ classId: 'c', termsVersion: 't' })).ok).toBe(false);
    expect(await memberAdapter([{ data: 'new', error: null }]).adapter
      .signUpAsMember({ classId: 'c', termsVersion: 't' })).toEqual({ ok: false, code: 'UNKNOWN' });
  });
});
