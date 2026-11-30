import { createCoursesAdminAdapter } from './coursesAdminAdapter';

// A stand-in for the chain supabase-js builds. Every statement is logged as
// { table, calls: [[method, ...args]] }; awaiting it resolves to the next
// programmed answer, or an empty success.
function fakeClient(answers = []) {
  const statements = [];
  const queue = [...answers];
  const client = {
    from(table) {
      const statement = { table, calls: [] };
      statements.push(statement);
      const builder = new Proxy({}, {
        get(_, method) {
          if (method === 'then') {
            const answer = queue.length ? queue.shift() : { data: null, error: null };
            return (resolve) => resolve(answer);
          }
          return (...args) => { statement.calls.push([method, ...args]); return builder; };
        },
      });
      return builder;
    },
  };
  return { client, statements };
}

const ROWS = { data: [{ id: 'x' }], error: null };
const NONE = { data: [], error: null };

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createCoursesAdminAdapter(async () => fake.client), ...fake };
};

const FIELDS = {
  genreId: 'salsa',
  teacherId: null,
  roomId: 'sala-1',
  level: 'Básico',
  note: null,
  monthlyPrice: 120,
  startsOn: '2026-11-30',
  endsOn: null,
};
const COURSE_ROW = {
  genre_id: 'salsa',
  teacher_id: null,
  room_id: 'sala-1',
  level: 'Básico',
  note: null,
  monthly_price: 120,
  starts_on: '2026-11-30',
  ends_on: null,
};
const SLOT = { weekday: 1, startsAt: '19:00', endsAt: '20:30' };
const SLOT_ROW = { weekday: 1, starts_at: '19:00', ends_at: '20:30' };

describe('createCoursesAdminAdapter', () => {
  it('lists courses with their monthly price, mapped to camelCase', async () => {
    const { adapter, statements } = adapterWith([{ data: [{ id: 'c-1', ...COURSE_ROW, monthly_price: '120.00' }], error: null }]);
    const result = await adapter.listCourses();
    expect(result).toEqual({ ok: true, data: [{ id: 'c-1', ...FIELDS, monthlyPrice: 120 }] });
    expect(statements[0].table).toBe('courses');
    expect(statements[0].calls[0][1]).toContain('monthly_price');
  });

  it('creates a course, then its slots, and returns the new id', async () => {
    const { adapter, statements } = adapterWith([{ data: { id: 'c-9' }, error: null }]);
    const result = await adapter.createCourse(FIELDS, [SLOT]);
    expect(result).toEqual({ ok: true, data: { id: 'c-9' } });
    expect(statements[0].calls).toContainEqual(['insert', COURSE_ROW]);
    expect(statements[1]).toEqual({
      table: 'course_slots',
      calls: [['insert', [{ course_id: 'c-9', ...SLOT_ROW }]]],
    });
  });

  it('removes the new course when its slots cannot be written', async () => {
    const { adapter, statements } = adapterWith([
      { data: { id: 'c-9' }, error: null },
      { data: null, error: { code: '42501', message: 'x' } },
    ]);
    const result = await adapter.createCourse(FIELDS, [SLOT]);
    expect(result).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(statements[2].table).toBe('courses');
    expect(statements[2].calls).toEqual([['delete'], ['eq', 'id', 'c-9']]);
  });

  it('refuses a repeated weekday and start before writing anything', async () => {
    const { adapter, statements } = adapterWith([]);
    const result = await adapter.createCourse(FIELDS, [SLOT, { ...SLOT, endsAt: '21:00' }]);
    expect(result).toEqual({ ok: false, code: 'INVALID' });
    expect(statements).toHaveLength(0);
  });

  it('updates and removes a course by id', async () => {
    const { adapter, statements } = adapterWith([ROWS, ROWS]);
    expect((await adapter.updateCourse('c-1', FIELDS)).ok).toBe(true);
    expect((await adapter.removeCourse('c-1')).ok).toBe(true);
    expect(statements[0].calls).toEqual([['update', COURSE_ROW], ['eq', 'id', 'c-1'], ['select', 'id']]);
    expect(statements[1].calls).toEqual([['delete'], ['eq', 'id', 'c-1'], ['select', 'id']]);
  });

  it('saves slots: deletes the removed, updates the changed, inserts the new', async () => {
    const { adapter, statements } = adapterWith([
      { data: [{ id: 's-1' }, { id: 's-2' }], error: null },
      ROWS,
      ROWS,
    ]);
    const result = await adapter.saveSlots('c-1', [
      {
        id: 's-2', weekday: 3, startsAt: '19:00', endsAt: '20:30',
      },
      { weekday: 5, startsAt: '19:00', endsAt: '20:30' },
    ]);
    expect(result.ok).toBe(true);
    expect(statements[0].table).toBe('course_slots');
    expect(statements[1].calls).toEqual([['delete'], ['in', 'id', ['s-1']], ['select', 'id']]);
    expect(statements[2].calls).toEqual([
      ['update', { weekday: 3, starts_at: '19:00', ends_at: '20:30' }],
      ['eq', 'id', 's-2'],
      ['select', 'id'],
    ]);
    expect(statements[3].calls).toEqual([
      ['insert', [{
        course_id: 'c-1', weekday: 5, starts_at: '19:00', ends_at: '20:30',
      }]],
    ]);
  });

  it('stops at the first failing statement of a slot save', async () => {
    const { adapter, statements } = adapterWith([
      { data: [{ id: 's-1' }], error: null },
      { data: null, error: { code: '57014', message: 'x' } },
    ]);
    const result = await adapter.saveSlots('c-1', [{ weekday: 5, startsAt: '19:00', endsAt: '20:00' }]);
    expect(result.ok).toBe(false);
    expect(statements).toHaveLength(2);
  });

  it('lists a course\'s cycles oldest first', async () => {
    const { adapter, statements } = adapterWith([
      {
        data: [{
          id: 'y-1', course_id: 'c-1', starts_on: '2026-11-30', ends_on: '2026-12-31',
        }],
        error: null,
      },
    ]);
    expect(await adapter.listCycles('c-1')).toEqual({
      ok: true,
      data: [{
        id: 'y-1', courseId: 'c-1', startsOn: '2026-11-30', endsOn: '2026-12-31',
      }],
    });
    expect(statements[0].calls).toContainEqual(['eq', 'course_id', 'c-1']);
    expect(statements[0].calls).toContainEqual(['order', 'starts_on']);
  });

  it('creates, updates and removes a cycle, and maps an overlap to OVERLAP', async () => {
    const { adapter, statements } = adapterWith([
      { data: null, error: null },
      ROWS,
      ROWS,
      { data: null, error: { code: '23P01', message: 'x' } },
    ]);
    const cycle = { startsOn: '2026-12-01', endsOn: '2026-12-31' };
    expect((await adapter.createCycle('c-1', cycle)).ok).toBe(true);
    expect((await adapter.updateCycle('y-1', cycle)).ok).toBe(true);
    expect((await adapter.removeCycle('y-1')).ok).toBe(true);
    expect(statements[0].calls).toEqual([['insert', { course_id: 'c-1', starts_on: '2026-12-01', ends_on: '2026-12-31' }]]);
    expect(statements[1].calls).toEqual([['update', { starts_on: '2026-12-01', ends_on: '2026-12-31' }], ['eq', 'id', 'y-1'], ['select', 'id']]);
    expect(statements[2].calls).toEqual([['delete'], ['eq', 'id', 'y-1'], ['select', 'id']]);
    expect(await adapter.createCycle('c-1', cycle)).toEqual({ ok: false, code: 'OVERLAP' });
  });

  it('reports NOT_FOUND when a course, slot or cycle write matches no row', async () => {
    const gone = { ok: false, code: 'NOT_FOUND' };
    const cycle = { startsOn: '2026-12-01', endsOn: '2026-12-31' };
    expect(await adapterWith([NONE]).adapter.updateCourse('c-1', FIELDS)).toEqual(gone);
    expect(await adapterWith([NONE]).adapter.removeCourse('c-1')).toEqual(gone);
    expect(await adapterWith([NONE]).adapter.updateCycle('y-1', cycle)).toEqual(gone);
    expect(await adapterWith([NONE]).adapter.removeCycle('y-1')).toEqual(gone);
  });

  it('stops a slot save at the first statement that matched no row', async () => {
    const stored = { data: [{ id: 's-1' }, { id: 's-2' }], error: null };
    const slot = { weekday: 5, startsAt: '19:00', endsAt: '20:00' };
    const other = { ...slot, weekday: 6 };
    const removal = adapterWith([stored, NONE]);
    expect(await removal.adapter.saveSlots('c-1', [{ id: 's-2', ...slot }, other])).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(removal.statements).toHaveLength(2);
    const update = adapterWith([stored, ROWS, NONE]);
    expect(await update.adapter.saveSlots('c-1', [{ id: 's-2', ...slot }, other])).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(update.statements).toHaveLength(3);
  });
});
