import { createHolidaysAdminAdapter } from './holidaysAdminAdapter';

function fakeClient(error = null, data = [{ id: 'x' }]) {
  const calls = [];
  const from = (table) => {
    const call = { table, filters: [] };
    calls.push(call);
    const builder = {
      insert: (values) => { call.insert = values; return builder; },
      update: (values) => { call.update = values; return builder; },
      delete: () => { call.delete = true; return builder; },
      eq: (column, value) => { call.filters.push([column, value]); return builder; },
      select: () => builder,
      then: (resolve) => resolve({ data, error }),
    };
    return builder;
  };
  return { calls, client: { from } };
}

describe('createHolidaysAdminAdapter', () => {
  it('adds a holiday', async () => {
    const { calls, client } = fakeClient();
    const adapter = createHolidaysAdminAdapter(async () => client);

    expect(await adapter.add({ day: '2026-12-25', name: 'Navidad' })).toEqual({ ok: true, data: null });
    expect(calls).toEqual([{
      table: 'holidays', filters: [], insert: { day: '2026-12-25', name: 'Navidad' },
    }]);
  });

  it('renames a holiday by its day, leaving the day alone', async () => {
    const { calls, client } = fakeClient();
    const adapter = createHolidaysAdminAdapter(async () => client);

    expect(await adapter.rename('2026-12-25', 'Navidad 2026')).toEqual({ ok: true, data: null });
    expect(calls).toEqual([{
      table: 'holidays', filters: [['day', '2026-12-25']], update: { name: 'Navidad 2026' },
    }]);
  });

  it('removes a holiday by its day', async () => {
    const { calls, client } = fakeClient();
    const adapter = createHolidaysAdminAdapter(async () => client);

    expect(await adapter.remove('2026-12-25')).toEqual({ ok: true, data: null });
    expect(calls).toEqual([{ table: 'holidays', filters: [['day', '2026-12-25']], delete: true }]);
  });

  it('fails with a code and nothing of the error', async () => {
    const { client } = fakeClient({ code: '42501', message: 'private detail' });
    const adapter = createHolidaysAdminAdapter(async () => client);

    const result = await adapter.add({ day: '2026-12-25', name: 'Navidad' });

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/private/);
  });

  it('reports NOT_FOUND when rename matches no row', async () => {
    const { client } = fakeClient(null, []);
    const adapter = createHolidaysAdminAdapter(async () => client);

    expect(await adapter.rename('2026-12-25', 'X')).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('reports NOT_FOUND when remove matches no row', async () => {
    const { client } = fakeClient(null, []);
    const adapter = createHolidaysAdminAdapter(async () => client);

    expect(await adapter.remove('2026-12-25')).toEqual({ ok: false, code: 'NOT_FOUND' });
  });
});
