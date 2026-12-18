import { createNewsAdminAdapter } from './newsAdminAdapter';

const imageUrl = (bucket, path) => `https://cdn.test/${bucket}/${path}`;
const ROW = {
  id: 'n1', image_path: 'old.jpg', description: 'Fiesta', show_from: '2026-11-25', show_until: '2026-12-19',
};

// A stand-in for supabase-js: table calls and storage calls are recorded in order.
function fakeClient({
  tableError = null, rows = [ROW], uploadError = null, removeError = null,
} = {}) {
  const calls = [];
  const from = (table) => {
    const call = { table, filters: [] };
    calls.push(call);
    const builder = {
      select: (columns) => { call.select = columns; return builder; },
      insert: (values) => { call.insert = values; return builder; },
      update: (values) => { call.update = values; return builder; },
      delete: () => { call.delete = true; return builder; },
      eq: (column, value) => { call.filters.push([column, value]); return builder; },
      order: (column, options) => { call.order = [column, options]; return builder; },
      then: (resolve) => resolve({ data: tableError ? null : rows, error: tableError }),
    };
    return builder;
  };
  const storage = {
    from: (bucket) => ({
      upload: async (path, file, options) => {
        calls.push({
          storage: 'upload', bucket, path, file, options,
        });
        return { data: uploadError ? null : { path }, error: uploadError };
      },
      remove: async (paths) => {
        calls.push({ storage: 'remove', bucket, paths });
        return { data: [], error: removeError };
      },
    }),
  };
  return { calls, client: { from, storage } };
}

const FILE = { type: 'image/png', size: 1000, name: 'afiche.png' };
const FIELDS = {
  description: 'Verano', showFrom: '2026-12-01', showUntil: '',
};

beforeEach(() => {
  vi.spyOn(crypto, 'randomUUID').mockReturnValue('uuid-1');
});

afterEach(() => vi.restoreAllMocks());

describe('createNewsAdminAdapter', () => {
  it('lists every poster, newest start first, with its image URL', async () => {
    const { calls, client } = fakeClient();
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.list()).toEqual({
      ok: true,
      data: [{
        id: 'n1', imagePath: 'old.jpg', url: 'https://cdn.test/news/old.jpg', description: 'Fiesta', showFrom: '2026-11-25', showUntil: '2026-12-19',
      }],
    });
    expect(calls).toEqual([{
      table: 'news', filters: [], select: 'id, image_path, description, show_from, show_until', order: ['show_from', { ascending: false }],
    }]);
  });

  it('creates a poster: uploads the image under a new name, then saves the row with no end date', async () => {
    const { calls, client } = fakeClient();
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.create({ file: FILE, ...FIELDS })).toEqual({ ok: true, data: null });
    expect(calls).toEqual([
      {
        storage: 'upload', bucket: 'news', path: 'uuid-1.png', file: FILE, options: { contentType: 'image/png', upsert: false },
      },
      {
        table: 'news',
        filters: [],
        insert: {
          image_path: 'uuid-1.png', description: 'Verano', show_from: '2026-12-01', show_until: null,
        },
        select: 'id',
      },
    ]);
  });

  it('saves no row when the upload fails', async () => {
    const { calls, client } = fakeClient({ uploadError: { message: 'Payload too large', statusCode: '413' } });
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    const result = await adapter.create({ file: FILE, ...FIELDS });

    expect(result.ok).toBe(false);
    expect(calls.filter((call) => call.table)).toEqual([]);
  });

  it('deletes the uploaded image when the row cannot be saved', async () => {
    const { calls, client } = fakeClient({ tableError: { code: '42501', message: 'denied' } });
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.create({ file: FILE, ...FIELDS })).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(calls.at(-1)).toEqual({ storage: 'remove', bucket: 'news', paths: ['uuid-1.png'] });
  });

  // A request whose answer was lost may have saved the row: its image must stay.
  const LOST_ANSWER = { message: 'TypeError: Failed to fetch', code: '' };

  it('keeps the uploaded image when the answer to the insert was lost', async () => {
    const { calls, client } = fakeClient({ tableError: LOST_ANSWER });
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.create({ file: FILE, ...FIELDS })).toEqual({ ok: false, code: 'NETWORK' });
    expect(calls.filter((call) => call.storage === 'remove')).toEqual([]);
  });

  it('keeps both images when the answer to the update was lost', async () => {
    const { calls, client } = fakeClient({ tableError: LOST_ANSWER });
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.update({ id: 'n1', imagePath: 'old.jpg' }, { file: FILE, ...FIELDS }))
      .toEqual({ ok: false, code: 'NETWORK' });
    expect(calls.filter((call) => call.storage === 'remove')).toEqual([]);
  });

  it('updates the words and dates of a poster and keeps its image when no file is given', async () => {
    const { calls, client } = fakeClient();
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.update({ id: 'n1', imagePath: 'old.jpg' }, { ...FIELDS, showUntil: '2026-12-31' }))
      .toEqual({ ok: true, data: null });
    expect(calls).toEqual([{
      table: 'news',
      filters: [['id', 'n1']],
      update: { description: 'Verano', show_from: '2026-12-01', show_until: '2026-12-31' },
      select: 'id',
    }]);
  });

  it('replaces the image: uploads the new one, points the row at it, then deletes the old one', async () => {
    const { calls, client } = fakeClient();
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.update({ id: 'n1', imagePath: 'old.jpg' }, { file: FILE, ...FIELDS }))
      .toEqual({ ok: true, data: null });
    expect(calls.map((call) => call.storage ?? call.table)).toEqual(['upload', 'news', 'remove']);
    expect(calls[1].update.image_path).toBe('uuid-1.png');
    expect(calls[2]).toEqual({ storage: 'remove', bucket: 'news', paths: ['old.jpg'] });
  });

  it('keeps the old image and deletes the new one when the row cannot be updated', async () => {
    const { calls, client } = fakeClient({ rows: [] });
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.update({ id: 'n1', imagePath: 'old.jpg' }, { file: FILE, ...FIELDS }))
      .toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(calls.at(-1)).toEqual({ storage: 'remove', bucket: 'news', paths: ['uuid-1.png'] });
  });

  it('deletes a poster and then its image', async () => {
    const { calls, client } = fakeClient();
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.remove({ id: 'n1', imagePath: 'old.jpg' })).toEqual({ ok: true, data: null });
    expect(calls).toEqual([
      {
        table: 'news', filters: [['id', 'n1']], delete: true, select: 'id',
      },
      { storage: 'remove', bucket: 'news', paths: ['old.jpg'] },
    ]);
  });

  it('keeps the image when the poster was already gone', async () => {
    const { calls, client } = fakeClient({ rows: [] });
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.remove({ id: 'n1', imagePath: 'old.jpg' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(calls.filter((call) => call.storage)).toEqual([]);
  });

  it('still succeeds when an image left behind cannot be deleted', async () => {
    const { client } = fakeClient({ removeError: { message: 'boom' } });
    const adapter = createNewsAdminAdapter(async () => client, imageUrl);

    expect(await adapter.remove({ id: 'n1', imagePath: 'old.jpg' })).toEqual({ ok: true, data: null });
  });
});
