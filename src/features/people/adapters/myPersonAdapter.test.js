import { createMyPersonAdapter } from './myPersonAdapter';

// rpc and from() are logged; both resolve to the next programmed answer.
function fakeClient(answers = []) {
  const statements = [];
  const queue = [...answers];
  const next = () => (queue.length ? queue.shift() : { data: null, error: null });
  const client = {
    rpc: async (name, args) => { statements.push({ rpc: name, args }); return next(); },
    from(table) {
      const statement = { table, calls: [] };
      statements.push(statement);
      const builder = new Proxy({}, {
        get(_, method) {
          if (method === 'then') return (resolve) => resolve(next());
          return (...args) => { statement.calls.push([method, ...args]); return builder; };
        },
      });
      return builder;
    },
  };
  return { client, statements };
}

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createMyPersonAdapter(async () => fake.client), ...fake };
};
const withCode = (code) => ({ data: null, error: { code, message: 'x' } });

describe('createMyPersonAdapter', () => {
  describe('get', () => {
    it('reads the people row of the account, filtered on it (an admin reads every row), as camelCase', async () => {
      const { adapter, statements } = adapterWith([{
        data: {
          id: 'p-1',
          phone: '+51987654321',
          dni: null,
          marketing_granted_at: '2026-12-01T10:00:00+00:00',
          marketing_granted_by: 'self',
          marketing_withdrawn_at: null,
        },
        error: null,
      }]);
      expect(await adapter.get('u-1')).toEqual({
        ok: true,
        data: {
          id: 'p-1',
          phone: '+51987654321',
          dni: null,
          marketingGrantedAt: '2026-12-01T10:00:00+00:00',
          marketingGrantedBy: 'self',
          marketingWithdrawnAt: null,
          marketingGranted: true,
        },
      });
      expect(statements[0].table).toBe('people');
      expect(statements[0].calls).toContainEqual(['eq', 'profile_id', 'u-1']);
      expect(statements[0].calls.find(([m]) => m === 'select')[1]).not.toMatch(/email|first_name/);
    });

    it('answers null data when the account has no person yet, and a withdrawn consent is not granted', async () => {
      const { adapter } = adapterWith([{ data: null, error: null }, {
        data: {
          id: 'p-1',
          phone: null,
          dni: null,
          marketing_granted_at: '2026-12-01T10:00:00+00:00',
          marketing_granted_by: 'self',
          marketing_withdrawn_at: '2026-12-02T10:00:00+00:00',
        },
        error: null,
      }]);
      expect(await adapter.get('u-1')).toEqual({ ok: true, data: null });
      expect((await adapter.get('u-1')).data.marketingGranted).toBe(false);
    });
  });

  describe('setPhone', () => {
    it('calls set_my_phone (blank removes the number) and answers null', async () => {
      const { adapter, statements } = adapterWith([{ data: null, error: null }]);
      expect(await adapter.setPhone('987654321')).toEqual({ ok: true, data: null });
      expect(statements[0]).toEqual({ rpc: 'set_my_phone', args: { p_phone: '987654321' } });
    });

    it('maps INVALID (a bad number), FORBIDDEN (not signed in) and NOT_FOUND (no person)', async () => {
      const { adapter } = adapterWith([withCode('22023'), withCode('42501'), withCode('P0002')]);
      expect(await adapter.setPhone('x')).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.setPhone('x')).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(await adapter.setPhone('x')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('setMarketing', () => {
    it('calls set_my_marketing with true to grant and false to withdraw', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.setMarketing(true)).toEqual({ ok: true, data: null });
      await adapter.setMarketing(false);
      expect(statements).toEqual([
        { rpc: 'set_my_marketing', args: { p_granted: true } },
        { rpc: 'set_my_marketing', args: { p_granted: false } },
      ]);
    });

    it('refuses anything but a boolean as INVALID without calling the database', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.setMarketing(null)).toEqual({ ok: false, code: 'INVALID' });
      expect(statements).toEqual([]);
    });

    it('maps NOT_FOUND when the caller has no person', async () => {
      const { adapter } = adapterWith([withCode('P0002')]);
      expect(await adapter.setMarketing(true)).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });
});
