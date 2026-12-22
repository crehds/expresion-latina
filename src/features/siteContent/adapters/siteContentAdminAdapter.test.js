import { createSiteContentAdminAdapter } from './siteContentAdminAdapter';

// A stand-in for the part of supabase-js the adapter uses: it logs the statement
// and answers with `error` (or success).
function setup({ error = null, data = [{ id: 'x' }] } = {}) {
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

  it('adds, changes and removes a video, snake_case and without its file', async () => {
    const { calls, adapter } = setup();
    const video = {
      title: 'Salsa', youtubeId: 'AbCdEf12345', genreId: 'salsa', teacherId: null, position: 3,
    };
    const row = {
      title: 'Salsa', youtube_id: 'AbCdEf12345', genre_id: 'salsa', teacher_id: null, position: 3,
    };

    expect(await adapter.videos.create(video)).toEqual({ ok: true, data: null });
    expect(await adapter.videos.update('v1', video)).toEqual({ ok: true, data: null });
    expect(await adapter.videos.remove('v1')).toEqual({ ok: true, data: null });
    expect(calls).toEqual([
      { table: 'videos', filters: [], insert: row },
      { table: 'videos', filters: [['id', 'v1']], update: row },
      { table: 'videos', filters: [['id', 'v1']], delete: true },
    ]);
  });

  it('adds, changes and removes a review, snake_case', async () => {
    const { calls, adapter } = setup();
    const review = {
      author: 'Lucía R.', text: 'Muy bien.', source: 'Instagram', sourceUrl: null, position: 1,
    };
    const row = {
      author: 'Lucía R.', body: 'Muy bien.', source: 'Instagram', source_url: null, position: 1,
    };

    expect(await adapter.reviews.create(review)).toEqual({ ok: true, data: null });
    expect(await adapter.reviews.update('r1', review)).toEqual({ ok: true, data: null });
    expect(await adapter.reviews.remove('r1')).toEqual({ ok: true, data: null });
    expect(calls).toEqual([
      { table: 'reviews', filters: [], insert: row },
      { table: 'reviews', filters: [['id', 'r1']], update: row },
      { table: 'reviews', filters: [['id', 'r1']], delete: true },
    ]);
  });

  it('reports NOT_FOUND when the video to change or remove is gone', async () => {
    const { adapter } = setup({ data: [] });

    expect(await adapter.videos.update('v1', { title: 'Salsa' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await adapter.videos.remove('v1')).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('fails with a code and nothing of the error', async () => {
    const { adapter } = setup({ data: null, error: { code: '42501', message: 'private detail' } });

    expect(await adapter.updateStudio(STUDIO)).toEqual({ ok: false, code: 'FORBIDDEN' });
  });
});
