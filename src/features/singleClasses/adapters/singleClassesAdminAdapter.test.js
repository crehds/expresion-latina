import fakeClient, { withCode } from '../../subscriptions/adapters/fakeClient.testutil';
import { createSingleClassesAdminAdapter } from './singleClassesAdminAdapter';

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createSingleClassesAdminAdapter(async () => fake.client), ...fake };
};

const ROW = {
  id: 'c-1',
  name: 'Taller de giros',
  genre_id: 'salsa',
  genre_name: 'Salsa',
  teacher_id: 't-1',
  teacher_name: 'Valeria',
  day: '2026-12-12',
  starts_at: '19:00:00',
  ends_at: '21:00:00',
  price: '35.00',
  places: 20,
  taken: 18,
  confirmed: 12,
  pending: 6,
  attended: 11,
  cancelled_at: '2026-12-08T15:00:00Z',
  cancel_reason: { party: 'teacher', label: 'Salud', detail: 'Se lesionó.' },
  postponements: [{
    day: '2026-12-05', starts_at: '10:00:00', ends_at: '12:00:00', reason: { party: 'academy', label: 'Mantenimiento del local', detail: null },
  }],
  owed: 11,
};
const CLASS = {
  id: 'c-1',
  name: 'Taller de giros',
  genreId: 'salsa',
  genreName: 'Salsa',
  teacherId: 't-1',
  teacherName: 'Valeria',
  day: '2026-12-12',
  startsAt: '19:00',
  endsAt: '21:00',
  price: 35,
  places: 20,
  taken: 18,
  confirmed: 12,
  pending: 6,
  attended: 11,
  cancelledAt: '2026-12-08T15:00:00Z',
  cancelReason: { party: 'teacher', label: 'Salud', detail: 'Se lesionó.' },
  postponements: [{
    day: '2026-12-05', startsAt: '10:00', endsAt: '12:00', reason: { party: 'academy', label: 'Mantenimiento del local', detail: null },
  }],
  owed: 11,
};

describe('createSingleClassesAdminAdapter', () => {
  it('lists the classes of a view', async () => {
    const { adapter, statements } = adapterWith([{ data: [ROW], error: null }]);
    expect(await adapter.list('upcoming')).toEqual({ ok: true, data: [CLASS] });
    expect(statements[0]).toEqual({ rpc: 'admin_list_single_classes', args: { p_view: 'upcoming' } });
  });

  it('reads one class, NOT_FOUND when there is none', async () => {
    const { adapter, statements } = adapterWith([
      { data: [ROW], error: null }, withCode('P0002'),
    ]);
    expect(await adapter.get('c-1')).toEqual({ ok: true, data: CLASS });
    expect(statements[0].args).toEqual({ p_id: 'c-1' });
    expect(await adapter.get('x')).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('creates and edits a class, returning its id', async () => {
    const { adapter, statements } = adapterWith([{ data: 'c-1', error: null }, { data: 'c-1', error: null }]);
    const fields = {
      name: 'Taller', genreId: 'salsa', teacherId: 't-1', day: '2026-12-12', startsAt: '19:00', endsAt: '21:00', price: 35, places: 20,
    };
    expect(await adapter.save(fields)).toEqual({ ok: true, data: { id: 'c-1' } });
    await adapter.save({ ...fields, id: 'c-1' });
    expect(statements.map((s) => s.args)).toEqual([
      {
        p_id: null, p_name: 'Taller', p_genre_id: 'salsa', p_teacher_id: 't-1', p_day: '2026-12-12', p_starts_at: '19:00', p_ends_at: '21:00', p_price: 35, p_places: 20,
      },
      expect.objectContaining({ p_id: 'c-1' }),
    ]);
  });

  it('cancels, restores and postpones a class', async () => {
    const nothing = { data: null, error: null };
    const { adapter, statements } = adapterWith([nothing, nothing, nothing]);
    expect(await adapter.cancel('c-1', { reasonId: 'teacher-health', detail: 'Se lesionó.' })).toEqual({ ok: true, data: null });
    await adapter.restore('c-1');
    await adapter.postpone('c-1', {
      day: '2026-12-19', startsAt: '16:00', endsAt: '18:00', reasonId: 'academy-maintenance', detail: null,
    });
    expect(statements).toEqual([
      { rpc: 'admin_cancel_single_class', args: { p_id: 'c-1', p_reason_id: 'teacher-health', p_detail: 'Se lesionó.' } },
      { rpc: 'admin_restore_single_class', args: { p_id: 'c-1' } },
      {
        rpc: 'admin_postpone_single_class',
        args: {
          p_id: 'c-1', p_day: '2026-12-19', p_starts_at: '16:00', p_ends_at: '18:00', p_reason_id: 'academy-maintenance', p_detail: null,
        },
      },
    ]);
  });

  it('says that a class with agreements or absences is in use (23503)', async () => {
    const { adapter } = adapterWith([withCode('23503'), withCode('23503')]);
    expect(await adapter.restore('c-1')).toEqual({ ok: false, code: 'IN_USE' });
    expect(await adapter.cancel('c-1', { reasonId: 'teacher-health', detail: null })).toEqual({ ok: false, code: 'IN_USE' });
  });

  it('says a clash with the room (23P01) and an invalid value (23514)', async () => {
    const { adapter } = adapterWith([withCode('23P01'), withCode('23514'), withCode('42501')]);
    expect(await adapter.save({})).toEqual({ ok: false, code: 'OVERLAP' });
    expect(await adapter.save({})).toEqual({ ok: false, code: 'INVALID' });
    expect(await adapter.save({})).toEqual({ ok: false, code: 'FORBIDDEN' });
  });

  it('asks what clashes with a day and hours, leaving one class out', async () => {
    const { adapter, statements } = adapterWith([{
      data: [{
        kind: 'course', label: 'Salsa · Principiantes', starts_at: '19:00:00', ends_at: '20:30:00',
      }],
      error: null,
    }]);
    expect(await adapter.clashes({
      day: '2026-12-12', startsAt: '19:00', endsAt: '21:00', excludeId: 'c-1',
    })).toEqual({
      ok: true,
      data: [{
        kind: 'course', label: 'Salsa · Principiantes', startsAt: '19:00', endsAt: '20:30',
      }],
    });
    expect(statements[0]).toEqual({
      rpc: 'admin_single_class_clashes',
      args: {
        p_day: '2026-12-12', p_starts_at: '19:00', p_ends_at: '21:00', p_exclude: 'c-1',
      },
    });
  });

  it('reads the sign-ups of a class', async () => {
    const { adapter, statements } = adapterWith([{
      data: [{
        subscription_id: 's-1', person_id: 'p-1', full_name: 'Ana Quispe', has_account: false, contact: 'ana@example.test', kind: 'email', status: 'pending', possible_duplicate: true, absent: false, amount: '35.00', paid: '20.00', created_at: '2026-12-02T15:00:00Z',
      }],
      error: null,
    }]);
    expect(await adapter.signups('c-1')).toEqual({
      ok: true,
      data: [{
        subscriptionId: 's-1', personId: 'p-1', fullName: 'Ana Quispe', hasAccount: false, contact: 'ana@example.test', kind: 'email', status: 'pending', possibleDuplicate: true, absent: false, amount: 35, paid: 20, createdAt: '2026-12-02T15:00:00Z',
      }],
    });
    expect(statements[0]).toEqual({ rpc: 'admin_single_class_signups', args: { p_class_id: 'c-1' } });
  });

  it('marks and clears an absence', async () => {
    const { adapter, statements } = adapterWith([{ data: null, error: null }, { data: null, error: null }, withCode('23514')]);
    expect(await adapter.markAbsence('s-1')).toEqual({ ok: true, data: null });
    expect(await adapter.clearAbsence('s-1')).toEqual({ ok: true, data: null });
    expect(statements.map((s) => [s.rpc, s.args])).toEqual([
      ['admin_mark_single_class_absence', { p_subscription_id: 's-1' }],
      ['admin_clear_single_class_absence', { p_subscription_id: 's-1' }],
    ]);
    expect(await adapter.markAbsence('s-1')).toEqual({ ok: false, code: 'INVALID' });
  });
});
