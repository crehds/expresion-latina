import createPanelAdapter from './panelAdapter';

function clientWith(answer) {
  const rpc = vi.fn().mockResolvedValue(answer);
  return { rpc, adapter: createPanelAdapter(() => Promise.resolve({ rpc })) };
}

describe('panelAdapter', () => {
  it('reads every postponement mark at once, by postponement', async () => {
    const select = vi.fn(async () => ({
      data: [
        { postponement_id: 'm1', plan_id: 'p1' },
        { postponement_id: 'm2', plan_id: 'p1' },
        { postponement_id: 'm1', plan_id: 'p2' },
      ],
      error: null,
    }));
    const from = vi.fn(() => ({ select }));
    const adapter = createPanelAdapter(() => Promise.resolve({ from }));

    expect(await adapter.postponementMisses()).toEqual({
      ok: true, data: new Map([['m1', ['p1', 'p2']], ['m2', ['p1']]]),
    });
    expect(from).toHaveBeenCalledWith('postponement_misses');
  });

  it('reads what waits for the admin', async () => {
    const { rpc, adapter } = clientWith({
      data: [{
        enrollments: 4, oldest_day: '2026-11-30', duplicates: 1, duplicate_name: 'Ana Quispe',
      }],
      error: null,
    });

    expect(await adapter.pending()).toEqual({
      ok: true,
      data: {
        enrollments: 4, oldestDay: '2026-11-30', duplicates: 1, duplicateName: 'Ana Quispe',
      },
    });
    expect(rpc).toHaveBeenCalledWith('admin_panel_pending');
  });

  it('asks a month by its first day and reads the money in cents', async () => {
    const { rpc, adapter } = clientWith({
      data: [{
        student_payments: 2,
        student_total: '50.50',
        refunds: 1,
        refund_total: '25.00',
        makeups: 2,
        compensations: 0,
        discounts: 1,
        discount_total: '15.00',
      }],
      error: null,
    });

    expect((await adapter.money('2019-03')).data).toEqual({
      studentPayments: 2,
      studentCents: 5050,
      refunds: 1,
      refundCents: 2500,
      makeups: 2,
      compensations: 0,
      discounts: 1,
      discountCents: 1500,
    });
    expect(rpc).toHaveBeenCalledWith('admin_panel_money', { p_month: '2019-03-01' });
  });

  it('reads the absences of a range', async () => {
    const { rpc, adapter } = clientWith({
      data: [{
        person_id: 'p1', full_name: 'Ana', course_id: 'c1', absences: 3, classes: 4,
      }],
      error: null,
    });

    expect((await adapter.absences({ from: '2026-12-01', to: '2026-12-31' })).data).toEqual([{
      personId: 'p1', name: 'Ana', courseId: 'c1', absences: 3, classes: 4,
    }]);
    expect(rpc).toHaveBeenCalledWith('admin_panel_absences', { p_from: '2026-12-01', p_to: '2026-12-31' });
  });

  it('answers a failure instead of throwing', async () => {
    const { adapter } = clientWith({ data: null, error: { code: '42501' } });

    expect(await adapter.pending()).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });
});
