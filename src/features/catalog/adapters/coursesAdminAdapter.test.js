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
    rpc(name, args) {
      statements.push({ rpc: name, args, calls: [] });
      return Promise.resolve(queue.length ? queue.shift() : { data: null, error: null });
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
  coursePrice: 240,
  startsOn: '2026-11-30',
  endsOn: '2027-01-31',
};
const COURSE_ROW = {
  genre_id: 'salsa',
  teacher_id: null,
  room_id: 'sala-1',
  level: 'Básico',
  note: null,
  course_price: 240,
  starts_on: '2026-11-30',
  ends_on: '2027-01-31',
};
const SLOT = { weekday: 1, startsAt: '19:00', endsAt: '20:30' };
const SLOT_ROW = { weekday: 1, starts_at: '19:00', ends_at: '20:30' };
const CYCLE = {
  startsOn: '2026-11-30', endsOn: '2026-12-31', monthlyPrice: 120, slots: [SLOT],
};
const CYCLE_ROW = { starts_on: '2026-11-30', ends_on: '2026-12-31', monthly_price: 120 };
const FAILED = { data: null, error: { code: '42501', message: 'x' } };
const withCode = (code) => ({ data: null, error: { code, message: 'x' } });
const callOf = (statement, method) => statement.calls.find(([name]) => name === method);

describe('createCoursesAdminAdapter', () => {
  it('carries no renter: no renterId in a course, no renter_id asked or written', async () => {
    const { adapter, statements } = adapterWith([
      { data: [{ id: 'c-1', ...COURSE_ROW, renter_id: 'r-1' }], error: null }, ROWS,
    ]);
    const result = await adapter.listCourses();
    expect(result.data[0]).not.toHaveProperty('renterId');
    expect(statements[0].calls[0][1]).not.toContain('renter_id');
    await adapter.updateCourse('c-1', { ...FIELDS, renterId: 'r-1' });
    expect(statements[1].calls[0]).toEqual(['update', COURSE_ROW]);
  });

  it('lists courses with their full-course price, mapped to camelCase', async () => {
    const { adapter, statements } = adapterWith([{ data: [{ id: 'c-1', ...COURSE_ROW, course_price: '240.00' }], error: null }]);
    const result = await adapter.listCourses();
    expect(result).toEqual({ ok: true, data: [{ id: 'c-1', ...FIELDS }] });
    expect(statements[0].table).toBe('courses');
    expect(statements[0].calls[0][1]).toContain('course_price');
    expect(statements[0].calls[0][1]).not.toContain('monthly_price');
  });

  it('creates a course, then its first cycle, then the cycle\'s slots, and returns the course id', async () => {
    const { adapter, statements } = adapterWith([
      { data: { id: 'c-9' }, error: null },
      { data: { id: 'y-9' }, error: null },
    ]);
    const result = await adapter.createCourse(FIELDS, CYCLE);
    expect(result).toEqual({ ok: true, data: { id: 'c-9' } });
    expect(statements.map((statement) => statement.table)).toEqual(['courses', 'course_cycles', 'cycle_slots']);
    expect(statements[0].calls).toContainEqual(['insert', COURSE_ROW]);
    expect(statements[1].calls).toEqual([
      ['insert', { course_id: 'c-9', ...CYCLE_ROW }], ['select', 'id'], ['single'],
    ]);
    expect(statements[2].calls).toEqual([['insert', [{ cycle_id: 'y-9', ...SLOT_ROW }]]]);
  });

  it('removes the new course when its first cycle cannot be written', async () => {
    const { adapter, statements } = adapterWith([{ data: { id: 'c-9' }, error: null }, FAILED]);
    const result = await adapter.createCourse(FIELDS, CYCLE);
    expect(result).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(statements[2]).toEqual({ table: 'courses', calls: [['delete'], ['eq', 'id', 'c-9']] });
    expect(statements).toHaveLength(3);
  });

  it('removes the new course when the slots of its first cycle cannot be written', async () => {
    const { adapter, statements } = adapterWith([
      { data: { id: 'c-9' }, error: null },
      { data: { id: 'y-9' }, error: null },
      FAILED,
    ]);
    const result = await adapter.createCourse(FIELDS, CYCLE);
    expect(result).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(statements[statements.length - 1]).toEqual({ table: 'courses', calls: [['delete'], ['eq', 'id', 'c-9']] });
  });

  it('refuses a repeated weekday and start before writing anything', async () => {
    const { adapter, statements } = adapterWith([]);
    const repeated = { ...CYCLE, slots: [SLOT, { ...SLOT, endsAt: '21:00' }] };
    expect(await adapter.createCourse(FIELDS, repeated)).toEqual({ ok: false, code: 'INVALID' });
    expect(await adapter.createCycle('c-1', repeated)).toEqual({ ok: false, code: 'INVALID' });
    expect(statements).toHaveLength(0);
  });

  it('updates and removes a course by id', async () => {
    const { adapter, statements } = adapterWith([ROWS, ROWS]);
    expect((await adapter.updateCourse('c-1', FIELDS)).ok).toBe(true);
    expect((await adapter.removeCourse('c-1')).ok).toBe(true);
    expect(statements[0].calls).toEqual([['update', COURSE_ROW], ['eq', 'id', 'c-1'], ['select', 'id']]);
    expect(statements[1].calls).toEqual([['delete'], ['eq', 'id', 'c-1'], ['select', 'id']]);
  });

  it('saves the slots of a cycle: updates the changed, inserts the new, deletes the removed', async () => {
    const { adapter, statements } = adapterWith([
      { data: [{ id: 's-1' }, { id: 's-2' }], error: null },
      ROWS,
      ROWS,
      ROWS,
    ]);
    const result = await adapter.saveSlots('y-1', [
      {
        id: 's-2', weekday: 3, startsAt: '19:00', endsAt: '20:30',
      },
      { weekday: 5, startsAt: '19:00', endsAt: '20:30' },
    ]);
    expect(result.ok).toBe(true);
    expect(statements[0]).toEqual({ table: 'cycle_slots', calls: [['select', 'id, weekday, starts_at'], ['eq', 'cycle_id', 'y-1']] });
    expect(statements[1].calls).toEqual([
      ['update', { weekday: 3, starts_at: '19:00', ends_at: '20:30' }],
      ['eq', 'id', 's-2'],
      ['select', 'id'],
    ]);
    expect(statements[2]).toEqual({
      table: 'cycle_slots',
      calls: [['insert', [{
        cycle_id: 'y-1', weekday: 5, starts_at: '19:00', ends_at: '20:30',
      }]]],
    });
    expect(statements[3].calls).toEqual([['delete'], ['in', 'id', ['s-1']], ['select', 'id']]);
  });

  it('leaves the cycle as it was when the room is rented over a new slot (nothing deleted)', async () => {
    const { adapter, statements } = adapterWith([
      { data: [{ id: 's-1', weekday: 3, starts_at: '14:00:00' }], error: null },
      { data: null, error: { code: '23P01', message: 'x' } },
    ]);
    const result = await adapter.saveSlots('y-1', [{ weekday: 0, startsAt: '10:00', endsAt: '12:00' }]);
    expect(result).toEqual({ ok: false, code: 'OVERLAP' });
    expect(statements.some((s) => s.calls.some(([m]) => m === 'delete'))).toBe(false);
  });

  it('turns a new slot that keeps a removed slot\'s weekday and start into an update of that row', async () => {
    const { adapter, statements } = adapterWith([
      { data: [{ id: 's-1', weekday: 3, starts_at: '14:00:00' }], error: null },
      ROWS,
    ]);
    const result = await adapter.saveSlots('y-1', [{ weekday: 3, startsAt: '14:00', endsAt: '15:00' }]);
    expect(result.ok).toBe(true);
    expect(statements).toHaveLength(2);
    expect(statements[1].calls).toEqual([
      ['update', { weekday: 3, starts_at: '14:00', ends_at: '15:00' }], ['eq', 'id', 's-1'], ['select', 'id'],
    ]);
  });

  it('deletes a removed slot first when a changed slot moves onto its weekday and start', async () => {
    const { adapter, statements } = adapterWith([
      {
        data: [{ id: 's-1', weekday: 1, starts_at: '19:00:00' }, { id: 's-2', weekday: 2, starts_at: '19:00:00' }],
        error: null,
      },
      ROWS,
      ROWS,
    ]);
    const result = await adapter.saveSlots('y-1', [{
      id: 's-2', weekday: 1, startsAt: '19:00', endsAt: '20:30',
    }]);
    expect(result.ok).toBe(true);
    expect(statements).toHaveLength(3);
    expect(statements[1].calls).toEqual([['delete'], ['in', 'id', ['s-1']], ['select', 'id']]);
    expect(statements[2].calls).toEqual([
      ['update', { weekday: 1, starts_at: '19:00', ends_at: '20:30' }], ['eq', 'id', 's-2'], ['select', 'id'],
    ]);
  });

  it('stops at the first failing statement of a slot save', async () => {
    const { adapter, statements } = adapterWith([
      { data: [{ id: 's-1' }], error: null },
      { data: null, error: { code: '57014', message: 'x' } },
    ]);
    const result = await adapter.saveSlots('y-1', [{ weekday: 5, startsAt: '19:00', endsAt: '20:00' }]);
    expect(result.ok).toBe(false);
    expect(statements).toHaveLength(2);
  });

  it('lists every cycle with its monthly price, oldest first', async () => {
    const { adapter, statements } = adapterWith([
      {
        data: [
          {
            id: 'y-1', course_id: 'c-1', starts_on: '2026-11-30', ends_on: '2026-12-31', monthly_price: '120.00',
          },
          {
            id: 'y-2', course_id: 'c-2', starts_on: '2027-01-01', ends_on: null, monthly_price: null,
          },
        ],
        error: null,
      },
    ]);
    expect(await adapter.listCycles()).toEqual({
      ok: true,
      data: [
        {
          id: 'y-1', courseId: 'c-1', startsOn: '2026-11-30', endsOn: '2026-12-31', monthlyPrice: 120,
        },
        {
          id: 'y-2', courseId: 'c-2', startsOn: '2027-01-01', endsOn: null, monthlyPrice: null,
        },
      ],
    });
    expect(statements[0].table).toBe('course_cycles');
    expect(statements[0].calls[0][1]).toContain('monthly_price');
    expect(statements[0].calls).toContainEqual(['order', 'starts_on']);
  });

  it('creates a cycle, then its slots, and returns the cycle id', async () => {
    const { adapter, statements } = adapterWith([{ data: { id: 'y-9' }, error: null }]);
    expect(await adapter.createCycle('c-1', CYCLE)).toEqual({ ok: true, data: { id: 'y-9' } });
    expect(statements[0].calls).toEqual([
      ['insert', { course_id: 'c-1', ...CYCLE_ROW }], ['select', 'id'], ['single'],
    ]);
    expect(statements[1]).toEqual({ table: 'cycle_slots', calls: [['insert', [{ cycle_id: 'y-9', ...SLOT_ROW }]]] });
  });

  it('removes the new cycle when its slots cannot be written', async () => {
    const { adapter, statements } = adapterWith([{ data: { id: 'y-9' }, error: null }, FAILED]);
    expect(await adapter.createCycle('c-1', CYCLE)).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(statements[2]).toEqual({ table: 'course_cycles', calls: [['delete'], ['eq', 'id', 'y-9']] });
  });

  it('updates an open cycle and removes a cycle, and maps an overlap to OVERLAP', async () => {
    const { adapter, statements } = adapterWith([
      ROWS,
      ROWS,
      { data: null, error: { code: '23P01', message: 'x' } },
    ]);
    const open = { ...CYCLE, endsOn: null, monthlyPrice: null };
    expect((await adapter.updateCycle('y-1', open)).ok).toBe(true);
    expect((await adapter.removeCycle('y-1')).ok).toBe(true);
    expect(statements[0].calls).toEqual([
      ['update', { starts_on: '2026-11-30', ends_on: null, monthly_price: null }], ['eq', 'id', 'y-1'], ['select', 'id'],
    ]);
    expect(statements[1].calls).toEqual([['delete'], ['eq', 'id', 'y-1'], ['select', 'id']]);
    expect(await adapter.createCycle('c-1', CYCLE)).toEqual({ ok: false, code: 'OVERLAP' });
  });

  it('reports NOT_FOUND when a course, slot or cycle write matches no row', async () => {
    const gone = { ok: false, code: 'NOT_FOUND' };
    expect(await adapterWith([NONE]).adapter.updateCourse('c-1', FIELDS)).toEqual(gone);
    expect(await adapterWith([NONE]).adapter.removeCourse('c-1')).toEqual(gone);
    expect(await adapterWith([NONE]).adapter.updateCycle('y-1', CYCLE)).toEqual(gone);
    expect(await adapterWith([NONE]).adapter.removeCycle('y-1')).toEqual(gone);
  });

  it('returns the lock detail of a sold cycle or course, and a bare IN_USE without one', async () => {
    const locked = (details) => ({ data: null, error: { code: '23503', message: 'x', details: JSON.stringify(details) } });
    const cycle = { confirmed: 2, pending: 1 };
    const inUse = (detail) => ({ ok: false, code: 'IN_USE', detail });
    expect(await adapterWith([locked(cycle)]).adapter.updateCycle('y-1', CYCLE)).toEqual(inUse(cycle));
    expect(await adapterWith([locked(cycle)]).adapter.removeCycle('y-1')).toEqual(inUse(cycle));
    expect(await adapterWith([locked({ subscriptions: 3 })]).adapter.updateCourse('c-1', FIELDS))
      .toEqual(inUse({ subscriptions: 3 }));
    expect(await adapterWith([locked({ packages: 1 })]).adapter.removeCourse('c-1'))
      .toEqual(inUse({ packages: 1 }));
    expect(await adapterWith([withCode('23503')]).adapter.removeCourse('c-1'))
      .toEqual({ ok: false, code: 'IN_USE' });
  });

  it('stops a slot save at the first statement that matched no row', async () => {
    const stored = { data: [{ id: 's-1' }, { id: 's-2' }], error: null };
    const slot = { weekday: 5, startsAt: '19:00', endsAt: '20:00' };
    const other = { ...slot, weekday: 6 };
    const update = adapterWith([stored, NONE]);
    expect(await update.adapter.saveSlots('y-1', [{ id: 's-2', ...slot }, other])).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(update.statements).toHaveLength(2);
    const removal = adapterWith([stored, ROWS, ROWS, NONE]);
    expect(await removal.adapter.saveSlots('y-1', [{ id: 's-2', ...slot }, other])).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(removal.statements).toHaveLength(4);
  });

  describe('class cancellations (cancelling one date of a course)', () => {
    it('lists cancellations with the reason embedded, whether it comes as an object, a list or nothing', async () => {
      const base = { course_id: 'c-1', date: '2026-12-07', starts_at: '19:00:00' };
      const { adapter, statements } = adapterWith([{
        data: [
          { id: 'k-1', ...base, class_cancellation_reasons: { reason: 'Teacher ill' } },
          { id: 'k-2', ...base, class_cancellation_reasons: [{ reason: 'Holiday' }] },
          { id: 'k-3', ...base, class_cancellation_reasons: null },
        ],
        error: null,
      }]);
      expect(await adapter.listCancellations()).toEqual({
        ok: true,
        data: [
          {
            id: 'k-1', courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: 'Teacher ill',
          },
          {
            id: 'k-2', courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: 'Holiday',
          },
          {
            id: 'k-3', courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: null,
          },
        ],
      });
      expect(callOf(statements[0], 'select')[1]).toContain('class_cancellation_reasons(reason)');
    });

    const CANCEL = {
      courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: 'Teacher ill',
    };

    it('cancels a date, then stores the reason', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'k-9' }, error: null }]);
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: true, data: { id: 'k-9' } });
      expect(statements.map((s) => s.table)).toEqual(['class_cancellations', 'class_cancellation_reasons']);
      expect(callOf(statements[0], 'insert')[1]).toEqual({ course_id: 'c-1', date: '2026-12-07', starts_at: '19:00' });
      expect(callOf(statements[1], 'insert')[1]).toEqual({ cancellation_id: 'k-9', reason: 'Teacher ill' });
    });

    it('stores no reason row when none is given', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'k-9' }, error: null }]);
      await adapter.cancelClassDate({ ...CANCEL, reason: null });
      await adapter.cancelClassDate({ ...CANCEL, reason: '' });
      expect(statements.map((s) => s.table)).toEqual(['class_cancellations', 'class_cancellations']);
    });

    it('removes the cancellation when its reason cannot be stored, and returns the failure', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'k-9' }, error: null }, FAILED]);
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(statements[2].table).toBe('class_cancellations');
      expect(callOf(statements[2], 'delete')).toBeDefined();
      expect(callOf(statements[2], 'eq')).toEqual(['eq', 'id', 'k-9']);
    });

    it('answers DUPLICATE for a second cancellation of one class and INVALID for a date with no class', async () => {
      const { adapter, statements } = adapterWith([withCode('23505'), withCode('23514')]);
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: false, code: 'DUPLICATE' });
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: false, code: 'INVALID' });
      expect(statements).toHaveLength(2);
    });

    it('restores a date by deleting its cancellation; OVERLAP when a rental took the slot', async () => {
      const { adapter, statements } = adapterWith([ROWS, NONE, withCode('23P01')]);
      expect(await adapter.restoreClassDate('k-1')).toEqual({ ok: true, data: null });
      expect(statements[0].table).toBe('class_cancellations');
      expect(await adapter.restoreClassDate('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.restoreClassDate('k-2')).toEqual({ ok: false, code: 'OVERLAP' });
    });
  });

  describe('teacher replacements (another teacher gives one class)', () => {
    it('lists the replacements with their internal note', async () => {
      const base = { course_id: 'c-1', date: '2026-12-16', starts_at: '19:00:00' };
      const { adapter, statements } = adapterWith([{
        data: [
          {
            id: 'r-1', ...base, teacher_id: 'camila', class_replacement_notes: { note: 'Congress' },
          },
          {
            id: 'r-2', ...base, teacher_id: 'javier', class_replacement_notes: null,
          },
        ],
        error: null,
      }]);
      expect(await adapter.listReplacements()).toEqual({
        ok: true,
        data: [
          {
            id: 'r-1', courseId: 'c-1', date: '2026-12-16', startsAt: '19:00', teacherId: 'camila', note: 'Congress',
          },
          {
            id: 'r-2', courseId: 'c-1', date: '2026-12-16', startsAt: '19:00', teacherId: 'javier', note: null,
          },
        ],
      });
      expect(statements[0].table).toBe('class_replacements');
      expect(callOf(statements[0], 'select')[1]).toContain('class_replacement_notes(note)');
    });

    const REPLACE = {
      courseId: 'c-1', date: '2026-12-16', startsAt: '19:00', teacherId: 'camila', note: 'Congress',
    };

    it('saves a replacement over its class, then its note', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'r-9' }, error: null }]);
      expect(await adapter.saveReplacement(REPLACE)).toEqual({ ok: true, data: { id: 'r-9' } });
      expect(statements.map((s) => s.table)).toEqual(['class_replacements', 'class_replacement_notes']);
      expect(callOf(statements[0], 'upsert').slice(1)).toEqual([
        {
          course_id: 'c-1', date: '2026-12-16', starts_at: '19:00', teacher_id: 'camila',
        },
        { onConflict: 'course_id,date,starts_at' },
      ]);
      expect(callOf(statements[1], 'upsert')[1]).toEqual({ replacement_id: 'r-9', note: 'Congress' });
    });

    it('deletes the note of a replacement saved without one', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'r-9' }, error: null }]);
      await adapter.saveReplacement({ ...REPLACE, note: null });
      expect(statements[1].table).toBe('class_replacement_notes');
      expect(callOf(statements[1], 'delete')).toBeDefined();
      expect(callOf(statements[1], 'eq')).toEqual(['eq', 'replacement_id', 'r-9']);
    });

    it('returns the failure of the note, and INVALID for a cancelled class or no class', async () => {
      const { adapter, statements } = adapterWith([
        { data: { id: 'r-9' }, error: null }, FAILED, withCode('23514'),
      ]);
      expect(await adapter.saveReplacement(REPLACE)).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(await adapter.saveReplacement(REPLACE)).toEqual({ ok: false, code: 'INVALID' });
      expect(statements).toHaveLength(3);
    });

    it('removes a replacement; NOT_FOUND when it is gone', async () => {
      const { adapter, statements } = adapterWith([ROWS, NONE]);
      expect(await adapter.removeReplacement('r-1')).toEqual({ ok: true, data: null });
      expect(statements[0].table).toBe('class_replacements');
      expect(callOf(statements[0], 'eq')).toEqual(['eq', 'id', 'r-1']);
      expect(await adapter.removeReplacement('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('cancellation agreements (S6 D3, D4)', () => {
    it('refuses to restore a class that has agreements: IN_USE', async () => {
      const { adapter } = adapterWith([withCode('23503')]);
      expect(await adapter.restoreClassDate('k-1')).toEqual({ ok: false, code: 'IN_USE' });
    });

    it('lists the agreements with their amount as a number and their internal note', async () => {
      const base = {
        cancellation_id: 'k-1', plan_id: 'l-1', compensation_id: null, amount: null, method: null, refunded_on: null, discount_used_by: null,
      };
      const { adapter, statements } = adapterWith([
        {
          data: [
            { id: 'a-1', kind: 'makeup', ...base },
            {
              id: 'a-2', kind: 'refund', ...base, amount: '45.50', method: 'qr', refunded_on: '2026-12-20',
            },
          ],
          error: null,
        },
        { data: [{ agreement_id: 'a-2', note: 'Pidió el dinero' }], error: null },
      ]);
      expect(await adapter.listAgreements()).toEqual({
        ok: true,
        data: [
          {
            id: 'a-1', cancellationId: 'k-1', planId: 'l-1', kind: 'makeup', compensationId: null, amount: null, method: null, refundedOn: null, discountUsedBy: null, note: null,
          },
          {
            id: 'a-2', cancellationId: 'k-1', planId: 'l-1', kind: 'refund', compensationId: null, amount: 45.5, method: 'qr', refundedOn: '2026-12-20', discountUsedBy: null, note: 'Pidió el dinero',
          },
        ],
      });
      expect(statements.map((s) => s.table)).toEqual(['cancellation_agreements', 'cancellation_agreement_notes']);
    });

    it('lists nothing without reading the notes when there are no agreements', async () => {
      const { adapter, statements } = adapterWith([{ data: [], error: null }]);
      expect(await adapter.listAgreements()).toEqual({ ok: true, data: [] });
      expect(statements).toHaveLength(1);
    });

    it('records an agreement through the rpc, with the compensation plan as the database reads it', async () => {
      const { adapter, statements } = adapterWith([{ data: 'a-9', error: null }]);
      const result = await adapter.recordAgreement({
        cancellationId: 'k-1',
        planId: 'l-1',
        kind: 'compensation',
        compensation: { cycleId: 'y-2', firstClass: '2027-01-04', classCount: 4 },
        note: 'Marta',
      });
      expect(result).toEqual({ ok: true, data: { id: 'a-9' } });
      expect(statements[0]).toMatchObject({
        rpc: 'admin_record_agreement',
        args: {
          p_cancellation_id: 'k-1',
          p_plan_id: 'l-1',
          p_kind: 'compensation',
          p_compensation: { cycle_id: 'y-2', first_class: '2027-01-04', class_count: 4 },
          p_amount: null,
          p_method: null,
          p_refunded_on: null,
          p_note: 'Marta',
        },
      });
    });

    it('records a refund with its amount, method and date, and no compensation', async () => {
      const { adapter, statements } = adapterWith([{ data: 'a-9', error: null }]);
      await adapter.recordAgreement({
        cancellationId: 'k-1', planId: 'l-1', kind: 'refund', amount: 45, method: 'cash', refundedOn: '2026-12-20',
      });
      expect(statements[0].args).toMatchObject({
        p_kind: 'refund', p_compensation: null, p_amount: 45, p_method: 'cash', p_refunded_on: '2026-12-20', p_note: null,
      });
    });

    it('maps the refusals of recording: INVALID, NOT_FOUND, FORBIDDEN', async () => {
      const { adapter } = adapterWith([withCode('23514'), withCode('P0002'), withCode('42501')]);
      const record = () => adapter.recordAgreement({
        cancellationId: 'k', planId: 'l', kind: 'discount', amount: 5,
      });
      expect((await record()).code).toBe('INVALID');
      expect((await record()).code).toBe('NOT_FOUND');
      expect((await record()).code).toBe('FORBIDDEN');
    });

    it('uses a discount on a subscription through the rpc and maps its refusals', async () => {
      const { adapter, statements } = adapterWith([{ data: null, error: null }, withCode('23505'), withCode('23514'), withCode('23503')]);
      expect(await adapter.useDiscount({ agreementId: 'a-1', subscriptionId: 's-2' })).toEqual({ ok: true, data: null });
      expect(statements[0]).toMatchObject({
        rpc: 'admin_use_discount', args: { p_agreement_id: 'a-1', p_subscription_id: 's-2' },
      });
      const use = () => adapter.useDiscount({ agreementId: 'a-1', subscriptionId: 's-2' });
      expect((await use()).code).toBe('DUPLICATE');
      expect((await use()).code).toBe('INVALID');
      expect((await use()).code).toBe('IN_USE');
    });

    it('removes an agreement through the rpc', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.removeAgreement('a-1')).toEqual({ ok: true, data: null });
      expect(statements[0]).toMatchObject({ rpc: 'admin_remove_agreement', args: { p_agreement_id: 'a-1' } });
    });
  });
});
