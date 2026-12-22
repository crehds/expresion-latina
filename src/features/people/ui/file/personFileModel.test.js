import {
  describeSubscription, openDiscounts, paymentRows, sellableCourses,
} from './personFileModel';
import { discountFor } from '../../../subscriptions/domain/openDiscounts';

const slot = (weekday, startsAt = '19:00', endsAt = '20:30') => ({
  id: `s${weekday}`, weekday, startsAt, endsAt,
});
const course = (id, name, cycles) => ({ id, name, cycles });
const cycle = (endsOn, slots) => ({
  id: `y-${endsOn}`, startsOn: '2026-12-01', endsOn, slots,
});

describe('sellableCourses', () => {
  const named = [
    course('c-2', 'Salsa · Principiantes', [cycle('2026-12-31', [slot(1), slot(3)])]),
    course('c-1', 'Bachata · Intermedio', [cycle('2026-12-31', [slot(2)])]),
    course('c-3', 'Kizomba · Intermedio', [cycle('2026-11-30', [slot(5)])]),
    course('c-4', 'Sin ciclo', []),
    course('c-5', 'Abierto', [{ ...cycle(null, [slot(1)]), endsOn: null }]),
    course('c-6', 'Ritmos Fit · Todos los niveles', [cycle('2026-12-31', [slot(1)])]),
    course('c-7', 'Ritmos Fit · Todos los niveles', [cycle('2026-12-31', [slot(6, '10:00', '11:00')])]),
  ];

  it('sorts by name and leaves out courses with no closed cycle that is not over', () => {
    expect(sellableCourses(named, '2026-12-02').map((c) => c.id))
      .toEqual(['c-1', 'c-6', 'c-7', 'c-2']);
  });

  it('tells same-name courses apart by days and hours, and only those', () => {
    const names = sellableCourses(named, '2026-12-02').map((c) => c.name);
    expect(names).toContain('Salsa · Principiantes');
    expect(names).toContain('Ritmos Fit · Todos los niveles · lunes, 19:00 a 20:30');
    expect(names).toContain('Ritmos Fit · Todos los niveles · sábado, 10:00 a 11:00');
  });
});

describe('describeSubscription, the classes of a partial plan (S6 D1)', () => {
  const dec = {
    id: 'y-1', courseId: 'c-1', startsOn: '2026-12-01', endsOn: '2026-12-31', slots: [slot(1), slot(3)],
  };
  const sub = {
    id: 's-1',
    origin: 'course',
    status: 'confirmed',
    source: 'admin',
    amount: 100,
    payments: [],
    plans: [{
      id: 'l-1', courseId: 'c-1', cycleId: 'y-1', firstClass: '2026-12-14', classCount: 3,
    }],
  };
  const ctx = {
    courses: new Map([['c-1', 'Salsa']]),
    cycles: new Map([['y-1', dec]]),
    holidays: [],
    now: new Date('2026-12-01T12:00:00Z'),
  };
  const line = (extra = {}) => describeSubscription(sub, { ...ctx, ...extra }).plans[0].classes;
  const cancelled = [{
    id: 'k-16', courseId: 'c-1', date: '2026-12-16', startsAt: '19:00',
  }];

  it('lists the classes as before when nothing is cancelled', () => {
    expect(line()).toBe('14, 16 y 21 de diciembre');
  });

  it('passes over a cancelled class the plan has no agreement for', () => {
    expect(line({ cancellations: cancelled, agreements: [] })).toBe('14, 21 y 23 de diciembre');
  });

  it('keeps a cancelled class the plan has an agreement for', () => {
    const agreements = [{ planId: 'l-1', cancellationId: 'k-16' }];
    expect(line({ cancellations: cancelled, agreements })).toBe('14, 16 y 21 de diciembre');
  });
});

describe('payments, refunds and discounts of cancelled classes (D5)', () => {
  const december = {
    id: 'y-1', courseId: 'c-1', startsOn: '2026-12-01', endsOn: '2026-12-31', slots: [slot(1)],
  };
  const sub = (id, planId, payments = []) => ({
    id,
    origin: 'course',
    status: 'confirmed',
    source: 'admin',
    amount: 100,
    payments,
    plans: [{
      id: planId, courseId: 'c-1', cycleId: 'y-1', firstClass: null, classCount: null,
    }],
  });
  const ctx = {
    courses: new Map([['c-1', 'Salsa']]),
    cycles: new Map([['y-1', december]]),
    holidays: [],
    cancellations: [{
      id: 'k-1', courseId: 'c-1', date: '2026-12-14', startsAt: '19:00',
    }],
    agreements: [],
    now: new Date('2026-12-20T12:00:00Z'),
  };
  const paid = {
    id: 'm-1', amount: 100, method: 'cash', paidOn: '2026-12-01',
  };
  const refund = {
    id: 'g-1', planId: 'l-1', cancellationId: 'k-1', kind: 'refund', amount: 20, method: 'qr', refundedOn: '2026-12-16',
  };

  it('lists only the payments, newest first, when there are no agreements', () => {
    const rows = paymentRows([sub('s-1', 'l-1', [paid])], ctx);
    expect(rows.map((r) => [r.id, r.amount, r.method, r.paidOn])).toEqual([['m-1', 100, 'cash', '2026-12-01']]);
  });

  it('adds a "Devolución" line for a refund agreement of the person\'s plans, leaving the payment as it was', () => {
    const rows = paymentRows([sub('s-1', 'l-1', [paid])], { ...ctx, agreements: [refund, { ...refund, id: 'g-2', planId: 'other' }] });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: 'g-1', refund: true, amount: 20, method: 'qr', paidOn: '2026-12-16',
    });
    expect(rows[0].what).toBe('Devolución · Salsa, diciembre, completo');
    expect(rows[1]).toMatchObject({ id: 'm-1', amount: 100 });
    expect(rows[1].refund).toBeUndefined();
  });

  it('names the open discounts of the person, oldest first, with the cancelled day', () => {
    const discount = (id, planId, extra = {}) => ({
      id, planId, cancellationId: 'k-1', kind: 'discount', amount: 20, discountUsedBy: null, ...extra,
    });
    const agreements = [
      discount('g-1', 'l-1'),
      discount('g-2', 'l-1', { discountUsedBy: 's-9' }),
      discount('g-3', 'other'),
      refund,
    ];
    expect(openDiscounts([sub('s-1', 'l-1')], { ...ctx, agreements }))
      .toEqual([{
        id: 'g-1', courseId: 'c-1', amount: 20, date: '2026-12-14',
      }]);
    expect(openDiscounts([sub('s-1', 'l-1')], ctx)).toEqual([]);
  });

  describe('of a single class', () => {
    const signup = {
      id: 's-7',
      origin: 'single',
      status: 'confirmed',
      source: 'web',
      amount: 35,
      expiresAt: '2026-12-13T02:00:00Z',
      payments: [{
        id: 'm-7', amount: 35, method: 'cash', paidOn: '2026-12-02',
      }],
      plans: [],
    };
    const agreement = (extra) => ({
      id: 'g-7', signupId: 's-7', planId: null, cancellationId: null, amount: 35, discountUsedBy: null, ...extra,
    });

    it('names the sign-up by its class day, not as a package', () => {
      expect(describeSubscription(signup, ctx)).toMatchObject({
        name: 'Clase suelta del 12 de diciembre', origin: 'Clase suelta',
      });
    });

    it('adds its refund to the payments', () => {
      const rows = paymentRows([signup], {
        ...ctx, agreements: [agreement({ kind: 'refund', method: 'transfer', refundedOn: '2026-12-08' })],
      });
      expect(rows.map((r) => [r.what, r.amount, Boolean(r.refund)])).toEqual([
        ['Devolución · Clase suelta del 12 de diciembre', 35, true],
        ['Clase suelta del 12 de diciembre', 35, false],
      ]);
    });

    it('offers its discount for any course', () => {
      const discounts = openDiscounts([signup], { ...ctx, agreements: [agreement({ kind: 'discount' })] });
      expect(discounts).toEqual([{
        id: 'g-7', courseId: null, amount: 35, date: null,
      }]);
      expect(discountFor(discounts, ['c-9'])).toBe(discounts[0]);
      expect(discountFor(discounts, [])).toBeNull();
      expect(discountFor([{ id: 'g-1', courseId: 'c-1' }], ['c-9'])).toBeNull();
    });
  });

  it('titles a compensation subscription "Compensación"', () => {
    const comp = { ...sub('s-2', 'l-2'), origin: 'compensation', amount: 0 };
    expect(describeSubscription(comp, ctx).name).toBe('Compensación');
  });
});
