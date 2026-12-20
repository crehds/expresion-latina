import { describe, expect, it } from 'vitest';
import {
  MAKEUP_LIMIT, classEnded, makeupOptions, makeupUsage, planClassStates, unrecoveredAbsences,
  validateMakeup,
} from './courseAttendance';

const cls = (day) => ({ date: `2026-12-${String(day).padStart(2, '0')}`, startsAt: '19:00', endsAt: '20:30' });
const cycle = [2, 7, 14, 16, 21, 23, 28, 30].map(cls);
const rosaPlan = cycle.slice(0, 4); // 2, 7, 14, 16
const missed7 = [{ classDate: '2026-12-07', startsAt: '19:00' }];
const recovered21 = [{
  missedDate: '2026-12-07', missedStartsAt: '19:00', makeupDate: '2026-12-21', makeupStartsAt: '19:00',
}];
const at = (iso) => new Date(iso);

describe('classEnded', () => {
  it('uses Lima time: 20:30 Lima is 01:30 UTC the next day', () => {
    const args = { date: '2026-12-02', endsAt: '20:30' };
    expect(classEnded({ ...args, now: at('2026-12-03T01:29:59Z') })).toBe(false);
    expect(classEnded({ ...args, now: at('2026-12-03T01:30:00Z') })).toBe(true);
  });
});

describe('planClassStates with a cancelled class', () => {
  // The database leaves a cancelled class out of the lists and refuses an absence on it.
  it('reads a cancelled class of the plan as cancelled, never as attended', () => {
    const states = planClassStates({
      classes: rosaPlan,
      absences: [],
      makeups: [],
      cancelled: [{ date: '2026-12-14', startsAt: '19:00' }],
      now: at('2026-12-20T12:00:00Z'),
    });

    expect(states.map((s) => s.state)).toEqual(['attended', 'attended', 'cancelled', 'attended']);
  });
});

describe('planClassStates', () => {
  const now = at('2026-12-15T12:00:00Z'); // after the 14th, before the 16th
  const states = planClassStates({
    classes: rosaPlan, absences: missed7, makeups: recovered21, now,
  });

  it('marks attended, absent (with its make-up) and enrolled', () => {
    expect(states.map((s) => s.state)).toEqual(['attended', 'absent', 'attended', 'enrolled']);
    expect(states[1].recoveredOn).toEqual({ date: '2026-12-21', startsAt: '19:00' });
    expect(states[0].recoveredOn).toBeNull();
  });

  it('keeps the class fields', () => {
    expect(states[0]).toMatchObject({ date: '2026-12-02', startsAt: '19:00', endsAt: '20:30' });
  });

  it('counts an absence before the class ended', () => {
    const early = planClassStates({
      classes: rosaPlan,
      absences: [{ classDate: '2026-12-16', startsAt: '19:00' }],
      makeups: [],
      now: at('2026-12-01T00:00:00Z'),
    });
    expect(early[3].state).toBe('absent');
    expect(early[0].state).toBe('enrolled');
  });

  it('is still enrolled until the class ends in Lima, attended right after', () => {
    const one = [cls(2)];
    const run = (iso) => planClassStates({
      classes: one, absences: [], makeups: [], now: at(iso),
    })[0].state;
    expect(run('2026-12-03T01:29:00Z')).toBe('enrolled');
    expect(run('2026-12-03T01:30:00Z')).toBe('attended');
  });
});

describe('makeupUsage', () => {
  it('Rosa (partial) used 1 of 2', () => {
    expect(makeupUsage({ plan: { kind: 'partial', from: '2026-12-02', count: 4 }, makeups: recovered21 }))
      .toEqual({
        applies: true, used: 1, remaining: 1, limit: MAKEUP_LIMIT,
      });
  });
  it('does not apply to Ana (full plan)', () => {
    expect(makeupUsage({ plan: { kind: 'full' }, makeups: [] }).applies).toBe(false);
  });
  it('reaches the limit', () => {
    const two = [...recovered21, { ...recovered21[0], missedDate: '2026-12-14', makeupDate: '2026-12-23' }];
    expect(makeupUsage({ plan: { kind: 'partial' }, makeups: two }))
      .toMatchObject({ used: 2, remaining: 0 });
  });
});

describe('unrecoveredAbsences', () => {
  it('leaves out the recovered ones', () => {
    const now = at('2026-12-20T12:00:00Z');
    const two = [...missed7, { classDate: '2026-12-14', startsAt: '19:00' }];
    const states = planClassStates({
      classes: rosaPlan, absences: two, makeups: recovered21, now,
    });
    expect(unrecoveredAbsences({ classStates: states }).map((c) => c.date)).toEqual(['2026-12-14']);
  });
});

describe('makeupOptions', () => {
  const base = {
    cycleClasses: cycle, planClasses: rosaPlan, cancelled: [], makeups: [],
  };
  it('offers the cycle classes outside the plan, in order', () => {
    expect(makeupOptions(base).map((c) => c.date))
      .toEqual(['2026-12-21', '2026-12-23', '2026-12-28', '2026-12-30']);
  });
  it('leaves out a cancelled class', () => {
    const cancelled = [{ date: '2026-12-23', startsAt: '19:00' }];
    expect(makeupOptions({ ...base, cancelled }).map((c) => c.date))
      .toEqual(['2026-12-21', '2026-12-28', '2026-12-30']);
  });
  it('leaves out a class already used as a make-up', () => {
    expect(makeupOptions({ ...base, makeups: recovered21 }).map((c) => c.date))
      .not.toContain('2026-12-21');
  });
  it('allows a past date and can end up empty', () => {
    expect(makeupOptions({ ...base, planClasses: cycle })).toEqual([]);
  });
});

describe('validateMakeup', () => {
  const options = [cls(21), cls(23)];
  const usage = {
    applies: true, used: 1, remaining: 1, limit: 2,
  };
  const ok = {
    missed: cls(7), makeup: cls(21), usage, options,
  };

  it('has no errors for a valid make-up', () => {
    expect(validateMakeup(ok)).toEqual([]);
  });
  it('reports everything at once, in order', () => {
    expect(validateMakeup({
      missed: null, makeup: null, usage: { ...usage, remaining: 0 }, options: [],
    }))
      .toEqual(['missed-required', 'date-required', 'limit-reached', 'no-classes-left']);
  });
  it('the mockup error state: limit reached, no classes left, no date', () => {
    expect(validateMakeup({
      missed: cls(14), makeup: null, usage: { ...usage, remaining: 0 }, options: [],
    }))
      .toEqual(['date-required', 'limit-reached', 'no-classes-left']);
  });
  it('rejects a make-up that is not offered', () => {
    expect(validateMakeup({ ...ok, makeup: cls(28) })).toEqual(['date-not-offered']);
  });
});

describe('planClassStates with a postponed class', () => {
  // 16 December 19:00 moves to Saturday 19 at 13:00-14:30 (S3: the same plan class).
  const moved = [{
    id: 'q-1', date: '2026-12-16', startsAt: '19:00', newDate: '2026-12-19', newStartsAt: '13:00', newEndsAt: '14:30',
  }];
  const run = (extra, now = '2026-12-20T12:00:00Z') => planClassStates({
    classes: rosaPlan, absences: [], makeups: [], postponements: moved, now: at(now), ...extra,
  });

  it('keeps the plan\'s class and adds the moved one at its new date, after it happened', () => {
    const states = run({});

    expect(states.map((s) => [s.date, s.startsAt, s.state])).toEqual([
      ['2026-12-02', '19:00', 'attended'],
      ['2026-12-07', '19:00', 'attended'],
      ['2026-12-14', '19:00', 'attended'],
      ['2026-12-16', '19:00', 'postponed'],
      ['2026-12-19', '13:00', 'attended'],
    ]);
    expect(states[3].movedTo).toEqual({ date: '2026-12-19', startsAt: '13:00', endsAt: '14:30' });
    expect(states[4].postponedFrom).toEqual({ date: '2026-12-16', startsAt: '19:00' });
  });

  it('reads the moved class by its new end: enrolled until then', () => {
    expect(run({}, '2026-12-17T12:00:00Z')[4].state).toBe('enrolled');
  });

  it('reads the mark "Por la postergación" as its own state, never as an absence', () => {
    const states = run({ misses: [{ postponementId: 'q-1' }] });

    expect(states[4].state).toBe('postponement-miss');
    expect(states.some((s) => s.state === 'absent')).toBe(false);
  });

  it('keeps an absence on the original key on the moved row, with its make-up', () => {
    const states = run({
      absences: [{ classDate: '2026-12-16', startsAt: '19:00' }],
      makeups: [{
        missedDate: '2026-12-16', missedStartsAt: '19:00', makeupDate: '2026-12-21', makeupStartsAt: '19:00',
      }],
    });

    expect(states[4]).toMatchObject({ state: 'absent', recoveredOn: { date: '2026-12-21', startsAt: '19:00' } });
    expect(unrecoveredAbsences({ classStates: states })).toEqual([]);
  });
});
