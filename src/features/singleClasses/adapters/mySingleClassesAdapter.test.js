import fakeClient, { withCode } from '../../subscriptions/adapters/fakeClient.testutil';
import { createMySingleClassesAdapter } from './mySingleClassesAdapter';

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createMySingleClassesAdapter(async () => fake.client), ...fake };
};

describe('mySingleClasses adapter', () => {
  it('reads the member sign-ups with my_single_class_signups', async () => {
    const { adapter, statements } = adapterWith([{
      data: [{
        subscription_id: 's-1',
        single_class_id: 'c-1',
        name: 'Bachata: clase abierta',
        day: '2026-12-20',
        starts_at: '10:00:00',
        ends_at: '12:00:00',
        teacher_name: 'Diego Alarcón Peña',
        status: 'confirmed',
        amount: '30.00',
        expires_at: '2026-12-20T17:00:00+00:00',
        cancelled: false,
        moved_from_day: '2026-12-13',
        moved_from_starts_at: '09:00:00',
        moved_from_ends_at: '11:00:00',
        paid: '30.00',
        agreement_kind: 'refund',
        agreement_amount: '30.00',
        agreement_method: 'qr',
        agreement_refunded_on: '2026-12-08',
      }, {
        subscription_id: 's-2',
        single_class_id: 'c-2',
        name: 'Taller de giros',
        day: '2026-12-12',
        starts_at: '19:00:00',
        ends_at: '21:00:00',
        teacher_name: 'Valeria Montoya Ríos',
        status: 'pending',
        amount: '35.00',
        expires_at: '2026-12-13T02:00:00+00:00',
        cancelled: true,
        moved_from_day: null,
        moved_from_starts_at: null,
        moved_from_ends_at: null,
        paid: '0',
        agreement_kind: null,
        agreement_amount: null,
        agreement_method: null,
        agreement_refunded_on: null,
      }],
      error: null,
    }]);

    expect(await adapter.listSignups()).toEqual({
      ok: true,
      data: [{
        subscriptionId: 's-1',
        classId: 'c-1',
        name: 'Bachata: clase abierta',
        day: '2026-12-20',
        startsAt: '10:00',
        endsAt: '12:00',
        teacherName: 'Diego Alarcón Peña',
        status: 'confirmed',
        amount: 30,
        expiresAt: '2026-12-20T17:00:00+00:00',
        cancelled: false,
        movedFrom: { day: '2026-12-13', startsAt: '09:00', endsAt: '11:00' },
        paid: 30,
        agreement: {
          kind: 'refund', amount: 30, method: 'qr', refundedOn: '2026-12-08',
        },
      }, {
        subscriptionId: 's-2',
        classId: 'c-2',
        name: 'Taller de giros',
        day: '2026-12-12',
        startsAt: '19:00',
        endsAt: '21:00',
        teacherName: 'Valeria Montoya Ríos',
        status: 'pending',
        amount: 35,
        expiresAt: '2026-12-13T02:00:00+00:00',
        cancelled: true,
        movedFrom: null,
        paid: 0,
        agreement: null,
      }],
    });
    expect(statements).toEqual([{ rpc: 'my_single_class_signups', args: undefined }]);
  });

  it('reads the teacher classes of a range with my_single_classes', async () => {
    const { adapter, statements } = adapterWith([{
      data: [{
        id: 'c-1',
        name: 'Taller de giros',
        genre_name: 'Salsa',
        day: '2026-12-12',
        starts_at: '19:00:00',
        ends_at: '21:00:00',
        places: 20,
        signed_up: 18,
      }],
      error: null,
    }]);

    expect(await adapter.listClasses('2026-12-01', '2026-12-31')).toEqual({
      ok: true,
      data: [{
        id: 'c-1',
        name: 'Taller de giros',
        genreName: 'Salsa',
        day: '2026-12-12',
        startsAt: '19:00',
        endsAt: '21:00',
        places: 20,
        signedUp: 18,
      }],
    });
    expect(statements).toEqual([{ rpc: 'my_single_classes', args: { p_from: '2026-12-01', p_to: '2026-12-31' } }]);
  });

  it('reads the names and attendance of one class with single_class_roster', async () => {
    const { adapter, statements } = adapterWith([{
      data: [{ display_name: 'Bruno Salas Vidal', absent: false }, { display_name: 'Carla Mendoza', absent: true }],
      error: null,
    }]);

    expect(await adapter.roster('c-1')).toEqual({
      ok: true,
      data: [{ name: 'Bruno Salas Vidal', absent: false }, { name: 'Carla Mendoza', absent: true }],
    });
    expect(statements).toEqual([{ rpc: 'single_class_roster', args: { p_class_id: 'c-1' } }]);
  });

  it('answers a failure with a code and nothing of the error', async () => {
    const { adapter } = adapterWith([withCode('42501')]);

    const result = await adapter.roster('c-1');

    expect(result.ok).toBe(false);
    expect(result.code).toBeTruthy();
    expect(JSON.stringify(result)).not.toMatch(/42501|x/);
  });
});
