import { describe, expect, it } from 'vitest';
import {
  holidaysOnClassDays, offeredCycle, offeredPackageMonth, paymentTotals, planClasses,
  cycleStarted, subscriptionState,
} from './subscriptions';
import { cycleSessions } from '../../catalog/domain/cycles';
import { cycleMonth } from '../../catalog/domain/monthRows';

const SALSA_SLOTS = [
  { weekday: 1, startsAt: '19:00', endsAt: '20:30' },
  { weekday: 3, startsAt: '19:00', endsAt: '20:30' },
];
const BACHATA_SLOTS = [
  { weekday: 2, startsAt: '19:00', endsAt: '21:00' },
  { weekday: 4, startsAt: '19:00', endsAt: '21:00' },
];
const HOLIDAYS = ['2026-12-08', '2026-12-09', '2026-12-25', '2027-01-01']
  .map((day) => ({ day, name: 'Feriado' }));
const DEC = { startsOn: '2026-12-01', endsOn: '2026-12-31' };
const JAN = { startsOn: '2027-01-01', endsOn: '2027-01-31' };
const NOV = { startsOn: '2026-11-01', endsOn: '2026-11-30' };
const dates = (classes) => classes.map((c) => c.date.slice(8));

const classesOf = (slots, cycle) => cycleSessions({ cycle, slots, holidays: HOLIDAYS });

describe('a cycle\'s classes (S4)', () => {
  it('Salsa December has 8 classes, the holidays are not classes', () => {
    expect(dates(classesOf(SALSA_SLOTS, DEC))).toEqual(['02', '07', '14', '16', '21', '23', '28', '30']);
  });

  it('Bachata December has 9 classes: 8 December is a holiday', () => {
    expect(classesOf(BACHATA_SLOTS, DEC)).toHaveLength(9);
  });

  it('names the holidays that fell on a class day, not the others', () => {
    const found = holidaysOnClassDays({ cycle: DEC, slots: SALSA_SLOTS, holidays: HOLIDAYS });
    expect(found.map((h) => h.day))
      .toEqual(['2026-12-09']);
  });
});

describe('a plan\'s classes (S4)', () => {
  const salsa = classesOf(SALSA_SLOTS, DEC);

  it('a full plan covers every class', () => {
    expect(planClasses({ classes: salsa, plan: { kind: 'full' } })).toEqual({ ok: true, classes: salsa });
  });

  it('a partial of 4 from the 2nd is 2, 7, 14, 16', () => {
    const result = planClasses({ classes: salsa, plan: { kind: 'partial', from: '2026-12-02', count: 4 } });
    expect(dates(result.classes)).toEqual(['02', '07', '14', '16']);
  });

  it('refuses more classes than are left', () => {
    const result = planClasses({ classes: salsa, plan: { kind: 'partial', from: '2026-12-28', count: 3 } });
    expect(result).toEqual({ ok: false, reason: 'too_many' });
  });

  it('refuses a first class that is not a class of the cycle (a holiday)', () => {
    const result = planClasses({ classes: salsa, plan: { kind: 'partial', from: '2026-12-09', count: 1 } });
    expect(result).toEqual({ ok: false, reason: 'not_a_class' });
  });

  it('refuses fewer than 1 class', () => {
    const result = planClasses({ classes: salsa, plan: { kind: 'partial', from: '2026-12-02', count: 0 } });
    expect(result).toEqual({ ok: false, reason: 'too_few' });
  });

  describe('with cancelled classes to skip (S6 D1)', () => {
    const at = (date) => ({ date, startsAt: '19:00' });
    const partial = { kind: 'partial', from: '2026-12-02', count: 4 };

    it('with nothing to skip gives the same classes', () => {
      const plain = planClasses({ classes: salsa, plan: partial });
      expect(planClasses({ classes: salsa, plan: partial, skip: [] })).toEqual(plain);
    });

    it('shifts one class past a cancelled one while the cycle has room', () => {
      const result = planClasses({ classes: salsa, plan: partial, skip: [at('2026-12-07')] });
      expect(dates(result.classes)).toEqual(['02', '14', '16', '21']);
    });

    it('keeps the class when there is no room left', () => {
      const result = planClasses({
        classes: salsa, plan: { kind: 'partial', from: '2026-12-16', count: 5 }, skip: [at('2026-12-21')],
      });
      expect(dates(result.classes)).toEqual(['16', '21', '23', '28', '30']);
    });

    it('spends the room one class at a time, earliest date first', () => {
      const result = planClasses({
        classes: salsa,
        plan: { kind: 'partial', from: '2026-12-16', count: 3 },
        skip: [at('2026-12-21'), at('2026-12-23'), at('2026-12-28')],
      });
      expect(dates(result.classes)).toEqual(['16', '28', '30']);
    });

    it('a class that is not in skip (it has an agreement) stays', () => {
      const result = planClasses({ classes: salsa, plan: partial, skip: [at('2026-12-14')] });
      expect(dates(result.classes)).toEqual(['02', '07', '16', '21']);
    });

    it('a full plan never shifts', () => {
      expect(planClasses({ classes: salsa, plan: { kind: 'full' }, skip: [at('2026-12-07')] }))
        .toEqual({ ok: true, classes: salsa });
    });

    it('still refuses what it refused', () => {
      expect(planClasses({
        classes: salsa, plan: { kind: 'partial', from: '2026-12-28', count: 3 }, skip: [at('2026-12-30')],
      })).toEqual({ ok: false, reason: 'too_many' });
    });
  });
});

describe('when a cycle has started (S7)', () => {
  const now = new Date('2026-12-02T01:00:00Z'); // 1 December 2026, 20:00 in Lima

  it('Bachata December has started, Salsa December has not', () => {
    expect(cycleStarted({ classes: classesOf(BACHATA_SLOTS, DEC), now })).toBe(true);
    expect(cycleStarted({ classes: classesOf(SALSA_SLOTS, DEC), now })).toBe(false);
  });
});

describe('which cycle the web offers (S7)', () => {
  const now = new Date('2026-12-02T01:00:00Z');
  const course = (slots) => ({
    cycles: [DEC, JAN].map((cycle) => ({ ...cycle, slots })),
    holidays: HOLIDAYS,
  });

  it('offers Salsa December and Bachata January', () => {
    expect(offeredCycle({ ...course(SALSA_SLOTS), now }).startsOn).toBe('2026-12-01');
    expect(offeredCycle({ ...course(BACHATA_SLOTS), now }).startsOn).toBe('2027-01-01');
  });

  it('offers none when there is none', () => {
    expect(offeredCycle({
      cycles: [{ ...NOV, slots: SALSA_SLOTS }], holidays: HOLIDAYS, now,
    })).toBeNull();
  });

  it('a package takes the first month all its courses can still be offered in', () => {
    const courses = [course(SALSA_SLOTS), course(BACHATA_SLOTS)];
    const month = offeredPackageMonth({ courses, now });
    expect(month.month).toBe('2027-01');
    expect(month.cycles.map((c) => c.startsOn)).toEqual(['2027-01-01', '2027-01-01']);
  });

  it('never offers an open cycle (no end date), the next closed one instead', () => {
    const open = { startsOn: '2026-12-01', endsOn: null, slots: SALSA_SLOTS };
    const jan = { ...JAN, slots: SALSA_SLOTS };
    expect(offeredCycle({ cycles: [open], holidays: HOLIDAYS, now })).toBeNull();
    expect(offeredCycle({ cycles: [open, jan], holidays: HOLIDAYS, now }).startsOn).toBe('2027-01-01');
  });

  it('never offers a cycle without classes', () => {
    const empty = { ...DEC, slots: [] };
    const jan = { ...JAN, slots: SALSA_SLOTS };
    expect(offeredCycle({ cycles: [empty], holidays: HOLIDAYS, now })).toBeNull();
    expect(offeredCycle({ cycles: [empty, jan], holidays: HOLIDAYS, now }).startsOn).toBe('2027-01-01');
  });

  it('a package takes each course\'s earliest offerable cycle of the month, whatever the array order', () => {
    const early = { ...DEC, startsOn: '2026-12-10', slots: SALSA_SLOTS };
    const late = { ...DEC, startsOn: '2026-12-21', slots: SALSA_SLOTS };
    const other = { ...DEC, slots: BACHATA_SLOTS, startsOn: '2026-12-15' };
    const month = offeredPackageMonth({
      courses: [
        { cycles: [late, early], holidays: HOLIDAYS },
        { cycles: [other], holidays: HOLIDAYS },
      ],
      now,
    });
    expect(month.month).toBe('2026-12');
    expect(month.cycles.map((c) => c.startsOn)).toEqual(['2026-12-10', '2026-12-15']);
  });

  it('a package skips an open cycle: its month needs closed cycles in every course', () => {
    const open = { startsOn: '2026-12-01', endsOn: null, slots: SALSA_SLOTS };
    const courses = [
      { cycles: [open, { ...JAN, slots: SALSA_SLOTS }], holidays: HOLIDAYS },
      { cycles: [{ ...DEC, startsOn: '2026-12-05', slots: BACHATA_SLOTS }, { ...JAN, slots: BACHATA_SLOTS }], holidays: HOLIDAYS },
    ];
    expect(offeredPackageMonth({ courses, now }).month).toBe('2027-01');
  });

  it('a package has no month when a course has none', () => {
    const courses = [course(SALSA_SLOTS), { cycles: [], holidays: [] }];
    expect(offeredPackageMonth({ courses, now })).toBeNull();
  });

  // A cycle's month is the catalog's (monthRows): a first stretch shorter than
  // 7 days counts with the next month (owner: "Regla del catálogo").
  const LATE_DEC_TO_JAN = { startsOn: '2026-12-28', endsOn: '2027-01-31' };
  const CHRISTMAS_TO_JAN = { startsOn: '2026-12-25', endsOn: '2027-01-31' };

  it('counts a cycle from 28 December to 31 January as January, as the catalog does', () => {
    expect(cycleMonth(LATE_DEC_TO_JAN)).toBe('2027-01');
    expect(cycleMonth(DEC)).toBe('2026-12');
    expect(cycleMonth(CHRISTMAS_TO_JAN)).toBe('2026-12');
    expect(cycleMonth({ startsOn: '2026-12-28', endsOn: '2027-01-03' })).toBe('2026-12');
  });

  it('offers a package for January when one course starts on 28 December and the other in January', () => {
    const courses = [
      { cycles: [{ ...LATE_DEC_TO_JAN, slots: SALSA_SLOTS }], holidays: HOLIDAYS },
      course(BACHATA_SLOTS),
    ];
    const month = offeredPackageMonth({ courses, now });
    expect(month.month).toBe('2027-01');
    expect(month.cycles.map((c) => c.startsOn)).toEqual(['2026-12-28', '2027-01-01']);
  });

  it('keeps a cycle whose first stretch is 7 days in December', () => {
    const courses = [
      { cycles: [{ ...CHRISTMAS_TO_JAN, slots: SALSA_SLOTS }], holidays: HOLIDAYS },
      { cycles: [{ ...DEC, startsOn: '2026-12-15', slots: BACHATA_SLOTS }], holidays: HOLIDAYS },
    ];
    const month = offeredPackageMonth({ courses, now });
    expect(month.month).toBe('2026-12');
    expect(month.cycles.map((c) => c.startsOn)).toEqual(['2026-12-25', '2026-12-15']);
  });

  it('offers no month when the courses\' cycles count in different months', () => {
    const courses = [
      { cycles: [{ ...LATE_DEC_TO_JAN, slots: SALSA_SLOTS }], holidays: HOLIDAYS },
      { cycles: [{ ...CHRISTMAS_TO_JAN, slots: BACHATA_SLOTS }], holidays: HOLIDAYS },
    ];
    expect(offeredPackageMonth({ courses, now })).toBeNull();
  });
});

describe('a subscription\'s shown state (S8)', () => {
  const now = new Date('2026-12-02T01:00:00Z');
  const past = '2026-12-01T05:00:00+00:00';
  const future = '2026-12-31T05:00:00+00:00';

  it('a pending subscription whose stored expiry has passed is expired', () => {
    expect(subscriptionState({ status: 'pending', expiresAt: past, now })).toBe('expired');
  });

  it('a pending one whose expiry is in the future, or unknown, stays pending', () => {
    expect(subscriptionState({ status: 'pending', expiresAt: future, now })).toBe('pending');
    expect(subscriptionState({ status: 'pending', expiresAt: null, now })).toBe('pending');
  });

  it.each(['confirmed', 'rejected', 'cancelled'])('%s is shown as stored, even past its expiry', (status) => {
    expect(subscriptionState({ status, expiresAt: past, now })).toBe(status);
  });
});

describe('payment totals', () => {
  it('shows paid, owed and the extra of an overpayment', () => {
    expect(paymentTotals({ amount: 160, payments: [{ amount: 100 }] }))
      .toMatchObject({
        paidCents: 10000, remainingCents: 6000, extraCents: 0, status: 'pending',
      });
    expect(paymentTotals({ amount: 160, payments: [{ amount: 100 }, { amount: 70 }] }))
      .toMatchObject({ remainingCents: 0, extraCents: 1000, status: 'overpaid' });
  });
});
