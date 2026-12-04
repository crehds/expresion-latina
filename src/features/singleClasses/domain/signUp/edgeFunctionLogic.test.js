import {
  clientIp, isVerified, parseSignUp, resultOfRpc, rpcArguments,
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
  ])('refuses %s', (_, value) => {
    expect(parseSignUp(value)).toBeNull();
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
