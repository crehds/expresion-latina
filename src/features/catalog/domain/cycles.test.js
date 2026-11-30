import { describe, expect, it } from 'vitest';
import {
  cycleSessions, firstCycle, holidaysInCycle, nextCycle,
} from './cycles';

// Mon/Wed/Fri at 19:00, the course used in the owner's examples.
const MON_WED_FRI = [
  { weekday: 1, startsAt: '19:00', endsAt: '20:30' },
  { weekday: 3, startsAt: '19:00', endsAt: '20:30' },
  { weekday: 5, startsAt: '19:00', endsAt: '20:30' },
];
const DECEMBER = { startsOn: '2026-12-01', endsOn: '2026-12-31' };
const CHRISTMAS = { day: '2026-12-25', name: 'Navidad' };

describe('firstCycle (S4)', () => {
  it('runs from a mid-month course start to the end of that month', () => {
    expect(firstCycle('2026-12-10')).toEqual({ startsOn: '2026-12-10', endsOn: '2026-12-31' });
  });

  it('is the whole calendar month when the course starts on the 1st', () => {
    expect(firstCycle('2026-12-01')).toEqual(DECEMBER);
  });

  it('ends on the last day of a short month', () => {
    expect(firstCycle('2027-02-08')).toEqual({ startsOn: '2027-02-08', endsOn: '2027-02-28' });
  });
});

describe('nextCycle (S4)', () => {
  it('is the next calendar month after a cycle whose start the admin moved earlier', () => {
    expect(nextCycle({ startsOn: '2026-11-30', endsOn: '2026-12-31' })).toEqual({
      startsOn: '2027-01-01',
      endsOn: '2027-01-31',
    });
  });

  it('crosses into a short month', () => {
    expect(nextCycle({ startsOn: '2027-01-01', endsOn: '2027-01-31' })).toEqual({
      startsOn: '2027-02-01',
      endsOn: '2027-02-28',
    });
  });
});

describe('cycleSessions (S5, S7)', () => {
  it('counts every Mon/Wed/Fri of December 2026: 13 classes', () => {
    expect(cycleSessions({ cycle: DECEMBER, slots: MON_WED_FRI })).toHaveLength(13);
  });

  it('drops a class that falls on a holiday: 12 classes with Christmas on a Friday', () => {
    const sessions = cycleSessions({ cycle: DECEMBER, slots: MON_WED_FRI, holidays: [CHRISTMAS] });
    expect(sessions).toHaveLength(12);
    expect(sessions.map((session) => session.date)).not.toContain('2026-12-25');
  });

  it('counts the extra class of a cycle moved to start on Monday 30 November: 14', () => {
    const cycle = { startsOn: '2026-11-30', endsOn: '2026-12-31' };
    const sessions = cycleSessions({ cycle, slots: MON_WED_FRI });
    expect(sessions).toHaveLength(14);
    expect(sessions[0]).toEqual({ date: '2026-11-30', startsAt: '19:00', endsAt: '20:30' });
  });

  it('gives a once-a-week course 4 classes in December 2026', () => {
    const mondays = cycleSessions({ cycle: DECEMBER, slots: [MON_WED_FRI[0]] });
    expect(mondays.map((session) => session.date)).toEqual([
      '2026-12-07',
      '2026-12-14',
      '2026-12-21',
      '2026-12-28',
    ]);
  });

  it('stops at the course end date', () => {
    const sessions = cycleSessions({ cycle: DECEMBER, slots: MON_WED_FRI, courseEndsOn: '2026-12-09' });
    expect(sessions.map((session) => session.date)).toEqual(['2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09']);
  });

  it('orders two classes on the same day by start time', () => {
    const slots = [
      { weekday: 1, startsAt: '20:00', endsAt: '21:00' },
      { weekday: 1, startsAt: '18:00', endsAt: '19:00' },
    ];
    const sessions = cycleSessions({ cycle: { startsOn: '2026-12-07', endsOn: '2026-12-07' }, slots });
    expect(sessions.map((session) => session.startsAt)).toEqual(['18:00', '20:00']);
  });
});

describe('holidaysInCycle (S7)', () => {
  it('lists only the holidays inside the cycle, in date order', () => {
    const holidays = [{ day: '2027-01-01', name: 'Año Nuevo' }, CHRISTMAS, { day: '2026-12-08', name: 'Inmaculada' }];
    expect(holidaysInCycle(DECEMBER, holidays)).toEqual([{ day: '2026-12-08', name: 'Inmaculada' }, CHRISTMAS]);
  });
});
