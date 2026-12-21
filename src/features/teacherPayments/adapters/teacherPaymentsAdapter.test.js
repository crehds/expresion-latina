import { createTeacherPaymentsAdapter } from './teacherPaymentsAdapter';

function clientWith(answer) {
  const calls = [];
  const builder = new Proxy({}, {
    get: (_, key) => (key === 'then'
      ? (resolve) => resolve(answer)
      : (...args) => { calls.push([key, ...args]); return builder; }),
  });
  const client = { rpc: builder.rpc, from: builder.from };
  return { adapter: createTeacherPaymentsAdapter(async () => client), calls };
}

describe('teacherPaymentsAdapter', () => {
  it('reads the taught classes of a range in camelCase', async () => {
    const { adapter, calls } = clientWith({
      error: null,
      data: [{
        kind: 'course', course_id: 'c1', single_class_id: null, class_name: null, teacher_id: 'a', titular_id: 'b', replacement_note: 'x', replacement_reason_party: 'teacher', replacement_reason_label: 'Personal', class_date: '2026-12-02', starts_at: '19:00:00', ends_at: '20:00:00', original_date: null,
      }],
    });

    const result = await adapter.listTaughtClasses({ from: '2026-12-01', to: '2026-12-31' });

    expect(calls).toEqual([['rpc', 'admin_taught_classes', { p_from: '2026-12-01', p_to: '2026-12-31' }]]);
    expect(result).toEqual({
      ok: true,
      data: [{
        kind: 'course', courseId: 'c1', singleClassId: null, className: null, teacherId: 'a', titularId: 'b', replacementReason: { party: 'teacher', label: 'Personal', detail: 'x' }, date: '2026-12-02', startsAt: '19:00', endsAt: '20:00', originalDate: null,
      }],
    });
  });

  it('lists the payments of a month by the day they were paid, then as recorded', async () => {
    const { adapter, calls } = clientWith({
      error: null,
      data: [{
        id: 'p', teacher_id: 'a', month: '2026-12-01', amount: '120.50', method: 'qr', paid_on: '2026-12-14', note: null,
      }],
    });

    const result = await adapter.listPayments('2026-12');

    expect(calls).toEqual([
      ['from', 'teacher_payments'],
      ['select', 'id, teacher_id, month, amount, method, paid_on, note'],
      ['eq', 'month', '2026-12-01'],
      ['order', 'paid_on'],
      ['order', 'created_at'],
    ]);
    expect(result.data).toEqual([{
      id: 'p', teacherId: 'a', month: '2026-12-01', amount: 120.5, method: 'qr', paidOn: '2026-12-14', note: null,
    }]);
  });

  it('records a payment against the first day of its month', async () => {
    const { adapter, calls } = clientWith({ error: null, data: null });

    await adapter.addPayment({
      teacherId: 'a', month: '2026-12', amount: 80.5, method: 'cash', paidOn: '2026-12-21', note: null,
    });

    expect(calls).toEqual([['from', 'teacher_payments'], ['insert', {
      teacher_id: 'a', month: '2026-12-01', amount: 80.5, method: 'cash', paid_on: '2026-12-21', note: null,
    }]]);
  });

  it('deletes a payment and says NOT_FOUND when nothing was there', async () => {
    const { adapter, calls } = clientWith({ error: null, data: [] });

    expect(await adapter.removePayment('p')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(calls).toEqual([['from', 'teacher_payments'], ['delete'], ['eq', 'id', 'p'], ['select', 'id']]);
  });
});
