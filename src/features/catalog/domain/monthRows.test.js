import { describe, expect, it } from 'vitest';
import {
  asksCoursePrice, cycleOn, monthRows, nextCycleFrom,
} from './monthRows';

// 2026-11-30 is a Monday.
const slots = [{ weekday: 1, startsAt: '18:00', endsAt: '19:30' }];
const cycle = (startsOn, endsOn, extra = {}) => ({
  startsOn, endsOn, monthlyPrice: 100, slots, ...extra,
});

describe('cycleOn', () => {
  const closed = cycle('2026-10-01', '2026-10-31');
  const open = cycle('2026-11-01', null);
  it('finds the cycle covering the date, bounds included', () => {
    expect(cycleOn([closed, open], '2026-10-31')).toBe(closed);
    expect(cycleOn([closed, open], '2026-11-01')).toBe(open);
    expect(cycleOn([closed, open], '2027-05-05')).toBe(open);
  });
  it('is null when no cycle covers it', () => {
    expect(cycleOn([closed], '2026-09-30')).toBeNull();
    expect(cycleOn([closed], '2026-11-01')).toBeNull();
  });
});

describe('monthRows', () => {
  // Same as delivery 1 (cycles.js): every slot is a class, so two slots on one weekday are two.
  it('counts each slot as a class, two on the same day included', () => {
    const twice = [...slots, { weekday: 1, startsAt: '20:00', endsAt: '21:00' }];
    const [row] = monthRows(cycle('2026-10-01', '2026-10-31', { slots: twice }), [], {});
    expect(row.classCount).toBe(8);
    expect(row.classes.slice(0, 2)).toEqual([
      { date: '2026-10-05', startsAt: '18:00', endsAt: '19:30' },
      { date: '2026-10-05', startsAt: '20:00', endsAt: '21:00' },
    ]);
  });

  it('gives one row per month with classes, price and slots', () => {
    const rows = monthRows(cycle('2026-10-01', '2026-11-30'), [], {});
    expect(rows.map((r) => [r.month, r.from, r.to, r.classCount])).toEqual([
      ['2026-10', '2026-10-01', '2026-10-31', 4],
      ['2026-11', '2026-11-01', '2026-11-30', 5],
    ]);
    expect(rows[0].classes[0].date).toBe('2026-10-05');
    expect(rows[0].monthlyPrice).toBe(100);
    expect(rows[0].slots).toBe(slots);
  });
  it('removes holidays from the classes', () => {
    const [row] = monthRows(cycle('2026-10-01', '2026-10-31'), [{ day: '2026-10-05', name: 'x' }], {});
    expect(row.classCount).toBe(3);
    expect(row.classes.map((c) => c.date)).not.toContain('2026-10-05');
  });
  it('counts a Monday 2026-11-30 start in December (S4)', () => {
    const rows = monthRows(cycle('2026-11-30', '2026-12-31'), [], {});
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ month: '2026-12', from: '2026-11-30', to: '2026-12-31' });
    expect(rows[0].classes.map((c) => c.date)).toContain('2026-11-30');
  });
  it('counts an end on 2026-01-02 in December (S4)', () => {
    const rows = monthRows(cycle('2025-12-01', '2026-01-02'), [], {});
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ month: '2025-12', from: '2025-12-01', to: '2026-01-02' });
  });
  it('does not fold a partial month of 7 days or more', () => {
    const rows = monthRows(cycle('2026-11-24', '2026-12-31'), [], {});
    expect(rows.map((r) => r.month)).toEqual(['2026-11', '2026-12']);
  });
  it('does not fold a cycle from the 1st to the last day', () => {
    expect(monthRows(cycle('2026-02-01', '2026-03-31'), [], {})).toHaveLength(2);
  });
  it('keeps one row for a cycle shorter than 7 days', () => {
    expect(monthRows(cycle('2026-11-10', '2026-11-12'), [], {})).toHaveLength(1);
  });
  it('labels two short partial months by the one holding more days', () => {
    const [row] = monthRows(cycle('2026-11-28', '2026-12-04'), [], {});
    expect(row).toMatchObject({ month: '2026-12', from: '2026-11-28', to: '2026-12-04' });
    expect(monthRows(cycle('2026-11-26', '2026-12-03'), [], {})[0].month).toBe('2026-11');
  });
  it('labels a tie by the later month', () => {
    expect(monthRows(cycle('2026-11-28', '2026-12-03'), [], {})[0].month).toBe('2026-12');
  });
  it('bounds an open cycle with until, and ignores until when closed', () => {
    const open = monthRows(cycle('2026-10-01', null), [], { until: '2026-11-15' });
    expect(open.map((r) => r.month)).toEqual(['2026-10', '2026-11']);
    expect(open[1].to).toBe('2026-11-30');
    expect(monthRows(cycle('2026-10-01', '2026-10-31'), [], { until: '2027-01-01' })).toHaveLength(1);
  });
});

describe('nextCycleFrom', () => {
  it('starts the day after, ends at month end, copies slots and price', () => {
    expect(nextCycleFrom(cycle('2026-10-01', '2026-10-31', { monthlyPrice: 80 }))).toEqual({
      startsOn: '2026-11-01', endsOn: '2026-11-30', monthlyPrice: 80, slots,
    });
  });
  it('is null while the previous cycle is open', () => {
    expect(nextCycleFrom(cycle('2026-10-01', null))).toBeNull();
  });
});

describe('asksCoursePrice', () => {
  it('asks only with a course end and a first cycle of more than one month row', () => {
    expect(asksCoursePrice({ courseEndsOn: '2027-03-31', firstCycle: cycle('2026-10-01', '2026-11-30') })).toBe(true);
    expect(asksCoursePrice({ courseEndsOn: '2027-03-31', firstCycle: cycle('2026-10-01', '2026-10-31') })).toBe(false);
    expect(asksCoursePrice({ courseEndsOn: '2027-03-31', firstCycle: cycle('2026-11-30', '2026-12-31') })).toBe(false);
  });
  it('does not ask without a course end or a cycle end', () => {
    expect(asksCoursePrice({ courseEndsOn: null, firstCycle: cycle('2026-10-01', '2026-11-30') })).toBe(false);
    expect(asksCoursePrice({ courseEndsOn: '2027-03-31', firstCycle: cycle('2026-10-01', null) })).toBe(false);
  });
});
