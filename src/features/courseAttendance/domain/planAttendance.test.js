import { describe, expect, it } from 'vitest';
import planAttendance from './planAttendance';

// Salsa · Principiantes, Mon and Wed 19:00-20:30; December 2026 without the holidays 8, 9 and 25.
const salsa = {
  startsOn: '2026-12-01',
  endsOn: '2026-12-31',
  slots: [
    { weekday: 1, startsAt: '19:00', endsAt: '20:30' },
    { weekday: 3, startsAt: '19:00', endsAt: '20:30' },
  ],
};
const holidays = ['2026-12-08', '2026-12-09', '2026-12-25'].map((day) => ({ day, name: 'Feriado' }));
const rosa = {
  courseId: 'c-1', cycleId: 'y-1', firstClass: '2026-12-02', classCount: 4,
};
const missed7 = [{ classDate: '2026-12-07', startsAt: '19:00' }];
const recovered21 = [{
  id: 'u-1', missedDate: '2026-12-07', missedStartsAt: '19:00', makeupDate: '2026-12-21', makeupStartsAt: '19:00',
}];
const base = {
  cycle: salsa, courseEndsOn: null, holidays, cancelled: [], now: new Date('2026-12-17T12:00:00Z'),
};

describe('planAttendance', () => {
  it('lists a partial plan\'s classes with their states, its make-ups and what is left to offer', () => {
    const result = planAttendance({
      ...base, plan: rosa, absences: missed7, makeups: recovered21,
    });

    expect(result.classes.map((c) => [c.date, c.state, c.recoveredOn?.date ?? null])).toEqual([
      ['2026-12-02', 'attended', null],
      ['2026-12-07', 'absent', '2026-12-21'],
      ['2026-12-14', 'attended', null],
      ['2026-12-16', 'attended', null],
    ]);
    expect(result.usage).toEqual({
      applies: true, used: 1, remaining: 1, limit: 2,
    });
    expect(result.unrecovered).toEqual([]);
    expect(result.options.map((c) => c.date)).toEqual(['2026-12-23', '2026-12-28', '2026-12-30']);
    expect(result.makeups).toEqual(recovered21);
  });

  it('gives a full plan every class of the cycle, with make-ups that do not apply', () => {
    const result = planAttendance({
      ...base,
      plan: {
        courseId: 'c-1', cycleId: 'y-1', firstClass: null, classCount: null,
      },
      absences: missed7,
      makeups: [],
    });

    expect(result.classes).toHaveLength(8);
    expect(result.usage.applies).toBe(false);
  });

  it('reads a cancelled class the plan has an agreement for as cancelled and never offers it', () => {
    const result = planAttendance({
      ...base,
      cancelled: [
        { id: 'k-14', date: '2026-12-14', startsAt: '19:00' },
        { id: 'k-23', date: '2026-12-23', startsAt: '19:00' },
      ],
      plan: { ...rosa, id: 'l-1' },
      agreements: [{ planId: 'l-1', cancellationId: 'k-14', kind: 'refund' }],
      absences: missed7,
      makeups: [],
    });

    expect(result.classes.find((c) => c.date === '2026-12-14').state).toBe('cancelled');
    expect(result.unrecovered.map((c) => c.date)).toEqual(['2026-12-07']);
    expect(result.options.map((c) => c.date)).toEqual(['2026-12-21', '2026-12-28', '2026-12-30']);
  });

  it('shifts a partial plan past a cancelled class it has no agreement for (S6 D1)', () => {
    const result = planAttendance({
      ...base,
      cancelled: [{ id: 'k-14', date: '2026-12-14', startsAt: '19:00' }],
      plan: { ...rosa, id: 'l-1' },
      absences: [],
      makeups: [],
    });

    expect(result.classes.map((c) => c.date)).toEqual(['2026-12-02', '2026-12-07', '2026-12-16', '2026-12-21']);
  });

  it('answers null when the plan\'s cycle is not known (a deleted cycle)', () => {
    expect(planAttendance({
      ...base, cycle: null, plan: rosa, absences: [], makeups: [],
    })).toBeNull();
  });

  it('adds a postponed class as its own row without changing the plan\'s classes or its make-ups', () => {
    const result = planAttendance({
      ...base,
      plan: rosa,
      absences: [],
      makeups: [],
      now: new Date('2026-12-20T12:00:00Z'),
      postponements: [{
        id: 'q-1', date: '2026-12-16', startsAt: '19:00', newDate: '2026-12-19', newStartsAt: '13:00', newEndsAt: '14:30',
      }],
      misses: [{ postponementId: 'q-1' }],
    });

    expect(result.classes.map((c) => [c.date, c.state])).toEqual([
      ['2026-12-02', 'attended'],
      ['2026-12-07', 'attended'],
      ['2026-12-14', 'attended'],
      ['2026-12-16', 'postponed'],
      ['2026-12-19', 'postponement-miss'],
    ]);
    expect(result.usage).toEqual({
      applies: true, used: 0, remaining: 2, limit: 2,
    });
    expect(result.unrecovered).toEqual([]);
  });
});
