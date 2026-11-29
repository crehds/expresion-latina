import { createCatalogAdapter } from './catalogAdapter';

const TABLES = {
  genres: [{ id: 'salsa' }],
  teachers: [{ id: 'ana' }],
  teacher_genres: [{ teacher_id: 'ana', genre_id: 'salsa' }],
  holidays: [{ day: '2026-12-08', name: 'Inmaculada Concepción' }],
  courses: [{ id: 'c1' }],
  course_slots: [{ id: 's1' }],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
};

// Answers each plain `.from(table).select(columns)` with the rows of that table,
// or with `error` for the table named in `failOn`.
function fakeClient({ failOn = null, error = { code: '57014', message: 'private detail' } } = {}) {
  const requests = [];
  return {
    requests,
    from: (table) => ({
      select: async (columns) => {
        requests.push({ table, columns });
        return table === failOn
          ? { data: null, error }
          : { data: TABLES[table], error: null };
      },
    }),
  };
}

describe('createCatalogAdapter', () => {
  it('loads the seven catalog tables and nothing else', async () => {
    const client = fakeClient();

    const result = await createCatalogAdapter(async () => client).loadCatalog();

    expect(result).toEqual({
      ok: true,
      data: {
        genres: TABLES.genres,
        teachers: TABLES.teachers,
        teacherGenres: TABLES.teacher_genres,
        holidays: TABLES.holidays,
        courses: TABLES.courses,
        courseSlots: TABLES.course_slots,
        rooms: TABLES.rooms,
      },
    });
    expect(client.requests.map(({ table }) => table).sort()).toEqual(Object.keys(TABLES).sort());
  });

  it('never asks for the price or the admin-only tables', async () => {
    const client = fakeClient();

    await createCatalogAdapter(async () => client).loadCatalog();

    expect(client.requests.map(({ columns }) => columns).join(',')).not.toMatch(/monthly_price/);
    expect(client.requests.map(({ table }) => table)).not.toContain('course_cycles');
  });

  it('fails with a code and nothing of the error when one table fails', async () => {
    const getClient = async () => fakeClient({ failOn: 'courses' });

    const result = await createCatalogAdapter(getClient).loadCatalog();

    expect(result.ok).toBe(false);
    expect(typeof result.code).toBe('string');
    expect(JSON.stringify(result)).not.toMatch(/private detail/);
  });

  it('fails instead of throwing when the client cannot be loaded', async () => {
    const getClient = vi.fn(async () => { throw new Error('offline'); });

    const result = await createCatalogAdapter(getClient).loadCatalog();

    expect(result.ok).toBe(false);
  });

  it('does not touch the client until a method runs', () => {
    const getClient = vi.fn();

    createCatalogAdapter(getClient);

    expect(getClient).not.toHaveBeenCalled();
  });
});
