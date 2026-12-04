import { createGenresAdminAdapter } from './genresAdminAdapter';

// A stand-in for the part of supabase-js the adapter uses: it logs the statement
// and answers with `error` (or success).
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

const GENRE = {
  id: 'salsa', name: 'Salsa', kind: 'class', description: 'Baile', accentColor: '#ff0000', position: 2,
};

describe('createGenresAdminAdapter', () => {
  it('creates a genre with the columns the table has, snake_case', async () => {
    const { calls, client } = fakeClient();
    const adapter = createGenresAdminAdapter(async () => client);

    expect(await adapter.create(GENRE)).toEqual({ ok: true, data: null });
    expect(calls).toEqual([{
      table: 'genres',
      filters: [],
      insert: {
        id: 'salsa', name: 'Salsa', kind: 'class', description: 'Baile', accent_color: '#ff0000', position: 2,
      },
    }]);
  });

  it('updates every editable field of a genre by id, never the id itself', async () => {
    const { calls, client } = fakeClient();
    const adapter = createGenresAdminAdapter(async () => client);

    expect(await adapter.update(GENRE)).toEqual({ ok: true, data: null });
    expect(calls).toEqual([{
      table: 'genres',
      filters: [['id', 'salsa']],
      update: {
        name: 'Salsa', kind: 'class', description: 'Baile', accent_color: '#ff0000', position: 2,
      },
    }]);
  });

  it('removes a genre by id', async () => {
    const { calls, client } = fakeClient();
    const adapter = createGenresAdminAdapter(async () => client);

    expect(await adapter.remove('salsa')).toEqual({ ok: true, data: null });
    expect(calls).toEqual([{ table: 'genres', filters: [['id', 'salsa']], delete: true }]);
  });

  it('fails with a code and nothing of the error', async () => {
    const { client } = fakeClient({ code: '42501', message: 'private detail' });
    const adapter = createGenresAdminAdapter(async () => client);

    const result = await adapter.create(GENRE);

    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/private/);
  });

  it('fails instead of throwing when the client cannot load', async () => {
    const adapter = createGenresAdminAdapter(async () => { throw new TypeError('x'); });

    expect((await adapter.remove('salsa')).ok).toBe(false);
  });

  it('reports NOT_FOUND when update matches no row', async () => {
    const { client } = fakeClient(null, []);
    const adapter = createGenresAdminAdapter(async () => client);

    expect(await adapter.update(GENRE)).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('reports NOT_FOUND when remove matches no row', async () => {
    const { client } = fakeClient(null, []);
    const adapter = createGenresAdminAdapter(async () => client);

    expect(await adapter.remove('salsa')).toEqual({ ok: false, code: 'NOT_FOUND' });
  });
});
