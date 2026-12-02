import { createDetailedRunner, lockDetail } from './lockDetail';

const of = (obj) => ({ code: '23503', details: JSON.stringify(obj) });

describe('lockDetail', () => {
  it('keeps the counts of a cycle, a course and a package lock', () => {
    expect(lockDetail(of({ confirmed: 2, pending: 1 }))).toEqual({ confirmed: 2, pending: 1 });
    expect(lockDetail(of({ subscriptions: 3 }))).toEqual({ subscriptions: 3 });
    expect(lockDetail(of({ packages: 1 }))).toEqual({ packages: 1 });
  });

  it('is null without usable details or for another code', () => {
    expect(lockDetail({ code: '23503', details: null })).toBeNull();
    expect(lockDetail({ code: '23503', details: 'Key (id)=(x) is still referenced' })).toBeNull();
    expect(lockDetail({ code: '23505', details: '{"pending":1}' })).toBeNull();
    expect(lockDetail(null)).toBeNull();
  });
});

describe('createDetailedRunner', () => {
  const runWith = (answer) => createDetailedRunner(async () => ({}))(async () => answer, (d) => d);

  it('adds the detail to a lock refusal and keeps the code', async () => {
    const result = await runWith({ data: null, error: of({ subscriptions: 2 }) });
    expect(result).toEqual({ ok: false, code: 'IN_USE', detail: { subscriptions: 2 } });
  });

  it('adds nothing to a success or to another refusal', async () => {
    expect(await runWith({ data: 1, error: null })).toEqual({ ok: true, data: 1 });
    expect((await runWith({ data: null, error: { code: '42501' } })).detail).toBeUndefined();
  });
});
