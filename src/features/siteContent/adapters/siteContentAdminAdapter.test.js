import { createSiteContentAdminAdapter } from './siteContentAdminAdapter';

// A stand-in for the part of supabase-js the adapter uses: it logs the statement
// and answers with `error` (or success).
function setup({ error = null, data = [{ id: 'x' }] } = {}) {
  const calls = [];
  const from = (table) => {
    const call = { table, filters: [] };
    calls.push(call);
    const builder = {
      update: (values) => { call.update = values; return builder; },
      eq: (column, value) => { call.filters.push([column, value]); return builder; },
      select: () => builder,
      then: (resolve) => resolve({ data, error }),
    };
    return builder;
  };
  return { calls, adapter: createSiteContentAdminAdapter(async () => ({ from })) };
}

const STUDIO = {
  name: 'Academia', address: 'Av. Uno 1', city: 'Lima', country: 'Perú', whatsapp: '+51960507583', email: 'hola@example.test', facebookUrl: 'https://www.facebook.com/a', instagramUrl: null, mapEmbedUrl: null,
};

describe('createSiteContentAdminAdapter', () => {
  it('updates the one row of the studio, snake_case', async () => {
    const { calls, adapter } = setup();

    expect(await adapter.updateStudio(STUDIO)).toEqual({ ok: true, data: null });
    expect(calls).toEqual([{
      table: 'studio',
      filters: [['id', true]],
      update: {
        name: 'Academia', address: 'Av. Uno 1', city: 'Lima', country: 'Perú', whatsapp: '+51960507583', email: 'hola@example.test', facebook_url: 'https://www.facebook.com/a', instagram_url: null, map_embed_url: null,
      },
    }]);
  });

  // RLS hides the row from who is not an admin: the update answers no rows.
  it('reports NOT_FOUND when no row was updated', async () => {
    expect(await setup({ data: [] }).adapter.updateStudio(STUDIO)).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('fails with a code and nothing of the error', async () => {
    const { adapter } = setup({ data: null, error: { code: '42501', message: 'private detail' } });

    expect(await adapter.updateStudio(STUDIO)).toEqual({ ok: false, code: 'FORBIDDEN' });
  });
});
