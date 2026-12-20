import { holdingsOf, reasonsOf, sidesOf } from './mergeModel';

const NOW = new Date('2026-12-04T15:00:00Z');
const GUEST = {
  id: 'g', accountId: null, email: 'ana@example.test', phone: '+51945112233',
};
const ACCOUNT = {
  id: 'a', accountId: 'acc', email: 'ana@example.test', phone: null,
};

describe('sidesOf', () => {
  it('keeps the account side whichever record was flagged', () => {
    const joined = { keep: ACCOUNT, drop: GUEST, twoAccounts: false };
    expect(sidesOf(GUEST, ACCOUNT)).toMatchObject(joined);
    expect(sidesOf(ACCOUNT, GUEST)).toMatchObject(joined);
  });

  it('keeps the record that was already there when neither has an account', () => {
    const other = { ...GUEST, id: 'h' };
    expect(sidesOf(GUEST, other)).toMatchObject({ keep: other, drop: GUEST, twoAccounts: false });
  });

  it('says two accounts cannot be joined', () => {
    expect(sidesOf(ACCOUNT, { ...ACCOUNT, id: 'b' }).twoAccounts).toBe(true);
  });
});

describe('reasonsOf', () => {
  it('names the email and the phone that match, with the phone written for people', () => {
    expect(reasonsOf({ emailMatches: true, phoneMatches: true }, GUEST)).toEqual([
      'Mismo correo: ana@example.test', 'Mismo teléfono: +51 945 112 233',
    ]);
    expect(reasonsOf({ emailMatches: false, phoneMatches: true }, GUEST)).toEqual(['Mismo teléfono: +51 945 112 233']);
  });
});

describe('holdingsOf', () => {
  const row = (id, extra) => ({
    id, status: 'pending', origin: 'course', packageName: null, ...extra,
  });
  const detail = (id, extra) => ({
    id, expiresAt: '2027-01-01T00:00:00Z', plans: [{ courseId: 'c-1' }], ...extra,
  });

  it('labels a compensation subscription "Compensación", not as a course', () => {
    const held = holdingsOf(
      [row('9', { status: 'confirmed', origin: 'compensation' })],
      [detail('9')],
      [{ id: 'c-1', name: 'Bachata · Intermedio' }],
      NOW,
    );
    expect(held.map((h) => h.label)).toEqual(['Compensación']);
  });

  it('lists what is pending or confirmed with the course, package or single class and its day', () => {
    const held = holdingsOf(
      [
        row('1', { status: 'confirmed' }),
        row('2', { origin: 'package', packageName: 'Salsa + Bachata' }),
        row('3', { origin: 'single', singleClassName: 'Taller de giros de salsa', singleClassDay: '2026-12-12' }),
      ],
      [detail('1'), detail('2'), detail('3', { plans: [] })],
      [{ id: 'c-1', name: 'Bachata · Intermedio' }],
      NOW,
    );
    expect(held).toEqual([
      {
        id: '1', name: 'Bachata · Intermedio', label: 'Bachata · Intermedio', state: 'confirmed',
      },
      {
        id: '2', name: 'Salsa + Bachata', label: 'Salsa + Bachata', state: 'pending',
      },
      {
        id: '3', name: 'Taller de giros de salsa', label: 'Taller de giros de salsa · sáb 12 de diciembre', state: 'pending',
      },
    ]);
  });

  it('leaves out the rejected and the expired', () => {
    const held = holdingsOf(
      [row('1', { status: 'rejected' }), row('2')],
      [detail('1'), detail('2', { expiresAt: '2026-12-01T00:00:00Z' })],
      [],
      NOW,
    );
    expect(held).toEqual([]);
  });
});
