import { createTeachersAdminAdapter } from './teachersAdminAdapter';

// A stand-in for the part of PostgREST the adapter talks to: every call on a
// table is recorded in order, and the builder resolves to the next queued answer.
function fakeClient(answers = []) {
  const calls = [];
  const queue = [...answers];
  const client = {
    from(table) {
      const entry = { table, steps: [] };
      calls.push(entry);
      const builder = new Proxy({}, {
        get(_, method) {
          if (method === 'then') {
            const answer = queue.length > 0 ? queue.shift() : { data: null, error: null };
            return (resolve) => resolve(answer);
          }
          return (...args) => {
            entry.steps.push([method, ...args]);
            return builder;
          };
        },
      });
      return builder;
    },
  };
  return { client, calls };
}

const adapterWith = (answers) => {
  const { client, calls } = fakeClient(answers);
  return { adapter: createTeachersAdminAdapter(async () => client), calls };
};

const TEACHER = {
  id: 'ana-perez',
  name: 'Ana Pérez',
  shortName: 'Ana',
  bio: 'Bailarina.',
  facebookUrl: null,
  instagramUrl: 'https://instagram.com/ana',
  tiktokUrl: null,
  birthDate: '1990-05-01',
  achievements: [{ title: 'Campeona', year: 2019 }],
  position: 4,
};

const denied = { data: null, error: { code: '42501', message: 'private detail' } };

describe('createTeachersAdminAdapter', () => {
  it('creates a teacher with the snake_case columns and no image or videos', async () => {
    const { adapter, calls } = adapterWith([{ data: null, error: null }]);

    expect(await adapter.create(TEACHER)).toEqual({ ok: true, data: null });
    expect(calls[0].table).toBe('teachers');
    expect(calls[0].steps).toEqual([['insert', {
      id: 'ana-perez',
      name: 'Ana Pérez',
      short_name: 'Ana',
      bio: 'Bailarina.',
      facebook_url: null,
      instagram_url: 'https://instagram.com/ana',
      tiktok_url: null,
      birth_date: '1990-05-01',
      achievements: [{ title: 'Campeona', year: 2019 }],
      position: 4,
    }]]);
  });

  it('updates the profile of one teacher without touching its id', async () => {
    const { adapter, calls } = adapterWith([{ data: [{ id: 'ana-perez' }], error: null }]);

    expect(await adapter.updateProfile(TEACHER)).toEqual({ ok: true, data: null });
    const [[, patch], [eq, column, value]] = calls[0].steps;
    expect(patch).not.toHaveProperty('id');
    expect(patch).not.toHaveProperty('position');
    expect(patch.short_name).toBe('Ana');
    expect([eq, column, value]).toEqual(['eq', 'id', 'ana-perez']);
  });

  it('reports NOT_FOUND when an update matches no row', async () => {
    const { adapter } = adapterWith([{ data: [], error: null }]);

    expect(await adapter.updateProfile(TEACHER)).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('replaces the genres: selected ones upserted in selection order, then the rest removed', async () => {
    const { adapter, calls } = adapterWith([]);

    expect(await adapter.replaceGenres('ana-perez', ['salsa', 'bachata'])).toEqual({ ok: true, data: null });
    expect(calls[0].table).toBe('teacher_genres');
    expect(calls[0].steps).toEqual([['upsert', [
      { teacher_id: 'ana-perez', genre_id: 'salsa', position: 0 },
      { teacher_id: 'ana-perez', genre_id: 'bachata', position: 1 },
    ], { onConflict: 'teacher_id,genre_id' }]]);
    expect(calls[1].steps).toEqual([
      ['delete'],
      ['eq', 'teacher_id', 'ana-perez'],
      ['not', 'genre_id', 'in', '(salsa,bachata)'],
    ]);
  });

  it('removes every genre of the teacher when none is selected, and upserts nothing', async () => {
    const { adapter, calls } = adapterWith([]);

    await adapter.replaceGenres('ana-perez', []);
    expect(calls).toHaveLength(1);
    expect(calls[0].steps).toEqual([['delete'], ['eq', 'teacher_id', 'ana-perez']]);
  });

  it('stops after a failed upsert, so a partial failure never removes a genre', async () => {
    const { adapter, calls } = adapterWith([denied]);

    expect(await adapter.replaceGenres('ana-perez', ['salsa'])).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(calls).toHaveLength(1);
  });

  it('removes a teacher and says NOT_FOUND when no row went', async () => {
    const found = adapterWith([{ data: [{ id: 'ana-perez' }], error: null }]);
    expect(await found.adapter.remove('ana-perez')).toEqual({ ok: true, data: null });
    expect(found.calls[0].steps).toEqual([['delete'], ['eq', 'id', 'ana-perez'], ['select', 'id']]);

    const gone = adapterWith([{ data: [], error: null }]);
    expect(await gone.adapter.remove('ana-perez')).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('lists the account links as camelCase', async () => {
    const { adapter, calls } = adapterWith([{ data: [{ teacher_id: 'ana-perez', profile_id: 'p-1' }], error: null }]);

    expect(await adapter.listAccountLinks()).toEqual({
      ok: true,
      data: [{ teacherId: 'ana-perez', profileId: 'p-1' }],
    });
    expect(calls[0]).toEqual({ table: 'teacher_accounts', steps: [['select', 'teacher_id, profile_id']] });
  });

  it('links and unlinks an account', async () => {
    const { adapter, calls } = adapterWith([]);

    expect(await adapter.link({ teacherId: 'ana-perez', profileId: 'p-1' })).toEqual({ ok: true, data: null });
    expect(calls[0]).toEqual({ table: 'teacher_accounts', steps: [['insert', { teacher_id: 'ana-perez', profile_id: 'p-1' }]] });

    expect(await adapter.unlink('ana-perez')).toEqual({ ok: true, data: null });
    expect(calls[1].steps).toEqual([['delete'], ['eq', 'teacher_id', 'ana-perez']]);
  });

  it('maps a refused write to its code and leaks nothing of the error', async () => {
    const { adapter } = adapterWith([denied]);

    const result = await adapter.link({ teacherId: 'ana-perez', profileId: 'p-1' });
    expect(result).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(JSON.stringify(result)).not.toMatch(/private detail/);
  });

  it('maps a client that cannot load to a failure result instead of throwing', async () => {
    const adapter = createTeachersAdminAdapter(async () => { throw new TypeError('Failed to fetch'); });

    expect(await adapter.create(TEACHER)).toEqual({ ok: false, code: 'NETWORK' });
  });
});
