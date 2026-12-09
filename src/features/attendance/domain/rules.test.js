import { cancelsLeft, controlState, controlsShown } from './rules';
import { occurrenceKey } from './occurrences';

const NOW = new Date('2026-09-28T12:00:00Z'); // Lima today: 2026-09-28
const DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * DAY_MS;

function occurrence(overrides = {}) {
  return {
    classDate: '2026-10-01',
    startTime: '19:00',
    endTime: '19:55',
    genreId: 'salsa',
    roomKey: 'sala-1',
    genreName: 'Salsa',
    roomLabel: 'Sala 1',
    startsAt: new Date(NOW.getTime() + 3 * DAY_MS),
    ...overrides,
  };
}

function period(startsOn, endsOn) {
  return { startsOn, endsOn };
}

describe('controlState', () => {
  it('is confirm for a covered class within the confirmation window', () => {
    const target = occurrence();

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set(),
    })).toBe('confirm');
  });

  it('is hidden for a class more than 7 days away, even when covered', () => {
    const target = occurrence({
      classDate: '2026-10-08',
      startsAt: new Date(NOW.getTime() + 10 * DAY_MS),
    });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set(),
    })).toBe('hidden');
  });

  it('is hidden when the member has no active period today', () => {
    const target = occurrence();

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [] },
      confirmedKeys: new Set(),
    })).toBe('hidden');
  });

  // "Class after paid-until" (Design D4): active today, but the only period
  // ends before this occurrence's own class date.
  it('is uncovered when active today but the class date is after paid-until', () => {
    const target = occurrence({ classDate: '2026-10-01' });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-09-30')] },
      confirmedKeys: new Set(),
    })).toBe('uncovered');
  });

  it('is cancel for a confirmed occurrence that has not started', () => {
    const target = occurrence();

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set([occurrenceKey(target)]),
    })).toBe('cancel');
  });

  it('is started for a confirmed occurrence that has already started', () => {
    const target = occurrence({ startsAt: new Date(NOW.getTime() - 1) });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set([occurrenceKey(target)]),
    })).toBe('started');
  });

  it('is hidden for a visitor (no membership)', () => {
    const target = occurrence();

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: null,
      confirmedKeys: new Set(),
    })).toBe('hidden');
  });

  // Precedence edges: these pin down the order the design specifies, not
  // just the six states in isolation.

  it('is cancel for a confirmed occurrence even once the membership has lapsed', () => {
    const target = occurrence();

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [] },
      confirmedKeys: new Set([occurrenceKey(target)]),
    })).toBe('cancel');
  });

  it('is confirm at exactly the 7-day boundary (the DB bound is inclusive)', () => {
    const target = occurrence({
      classDate: '2026-10-05',
      startsAt: new Date(NOW.getTime() + SEVEN_DAYS_MS),
    });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set(),
    })).toBe('confirm');
  });

  it('is hidden one millisecond past the 7-day boundary', () => {
    const target = occurrence({
      classDate: '2026-10-05',
      startsAt: new Date(NOW.getTime() + SEVEN_DAYS_MS + 1),
    });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set(),
    })).toBe('hidden');
  });

  // A confirmation is always made inside the window, but a client whose
  // clock runs behind the server can still see it more than 7 days away.
  // cancel_own_before_start has no window bound, so the control must stay.
  it('is cancel for a confirmed occurrence beyond the 7-day window', () => {
    const target = occurrence({
      classDate: '2026-10-05',
      startsAt: new Date(NOW.getTime() + SEVEN_DAYS_MS + 1),
    });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set([occurrenceKey(target)]),
    })).toBe('cancel');
  });

  it('is started when startsAt exactly equals now', () => {
    const target = occurrence({ startsAt: new Date(NOW.getTime()) });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-09-01', '2026-10-31')] },
      confirmedKeys: new Set(),
    })).toBe('started');
  });

  it('is hidden for a future prepaid period that covers the class date but not today', () => {
    const target = occurrence({
      classDate: '2026-10-03',
      startsAt: new Date(NOW.getTime() + 5 * DAY_MS),
    });

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: { periods: [period('2026-10-01', '2026-10-31')] },
      confirmedKeys: new Set(),
    })).toBe('hidden');
  });

  it('is hidden for a visitor even when the occurrence key is already in confirmedKeys', () => {
    const target = occurrence();

    expect(controlState({
      occurrence: target,
      now: NOW,
      membership: null,
      confirmedKeys: new Set([occurrenceKey(target)]),
    })).toBe('hidden');
  });
});

// Administrators have free access to classes (migration 20261022120000): the
// same button as a member, without a paid period. Every other rule stays.
describe('controlState for an administrator', () => {
  const asAdmin = (overrides = {}) => controlState({
    occurrence: occurrence(),
    now: NOW,
    membership: { periods: [] },
    confirmedKeys: new Set(),
    isAdmin: true,
    ...overrides,
  });

  it('is confirm with no paid period at all', () => {
    expect(asAdmin()).toBe('confirm');
  });

  it('is confirm when the periods end before the class, where a member is uncovered', () => {
    const periods = [period('2026-09-01', '2026-09-30')];

    expect(asAdmin({ membership: { periods } })).toBe('confirm');
    expect(asAdmin({ membership: { periods }, isAdmin: false })).toBe('uncovered');
  });

  it('is confirm when the only period has not started, where a member sees nothing', () => {
    const periods = [period('2026-10-01', '2026-10-31')];

    expect(asAdmin({ membership: { periods } })).toBe('confirm');
    expect(asAdmin({ membership: { periods }, isAdmin: false })).toBe('hidden');
  });

  it('reads a missing flag as not an administrator', () => {
    expect(asAdmin({ isAdmin: undefined })).toBe('hidden');
  });

  it('keeps the 7-day window: a class further ahead is hidden', () => {
    const target = occurrence({
      classDate: '2026-10-08',
      startsAt: new Date(NOW.getTime() + SEVEN_DAYS_MS + 1),
    });

    expect(asAdmin({ occurrence: target })).toBe('hidden');
  });

  it('is confirm at exactly the 7-day boundary, like the database bound', () => {
    const target = occurrence({
      classDate: '2026-10-05',
      startsAt: new Date(NOW.getTime() + SEVEN_DAYS_MS),
    });

    expect(asAdmin({ occurrence: target })).toBe('confirm');
  });

  it('keeps a class that has started closed', () => {
    const target = occurrence({ startsAt: new Date(NOW.getTime()) });

    expect(asAdmin({ occurrence: target })).toBe('started');
  });

  it('is cancel for a class the administrator already confirmed', () => {
    const target = occurrence();

    expect(asAdmin({
      occurrence: target,
      confirmedKeys: new Set([occurrenceKey(target)]),
    })).toBe('cancel');
  });

  it('is hidden while the membership data is not there yet, as for any viewer', () => {
    expect(asAdmin({ membership: null })).toBe('hidden');
  });
});

describe('controlsShown', () => {
  it('shows none to a visitor', () => {
    expect(controlsShown({ membership: null, now: NOW })).toBe(false);
    expect(controlsShown({ membership: null, now: NOW, isAdmin: true })).toBe(false);
  });

  it('shows them to an administrator with no payment at all', () => {
    expect(controlsShown({ membership: { periods: [] }, now: NOW, isAdmin: true })).toBe(true);
  });

  it('counts only the exact true as an administrator', () => {
    expect(controlsShown({ membership: { periods: [] }, now: NOW, isAdmin: 'yes' })).toBe(false);
  });

  it('shows them to a member whose payment covers today in Lima, its last day included', () => {
    expect(controlsShown({ membership: { periods: [period('2026-09-01', '2026-09-28')] }, now: NOW })).toBe(true);
  });

  it('shows none to a member whose payment ended or starts later', () => {
    const periods = [period('2026-08-01', '2026-09-27'), period('2026-09-29', '2026-10-28')];
    expect(controlsShown({ membership: { periods }, now: NOW })).toBe(false);
  });
});

describe('cancelsLeft', () => {
  const key = (classDate, startTime) => occurrenceKey({
    classDate, startTime, genreId: 'salsa', roomKey: 'sala-1',
  });
  const lapsed = { periods: [period('2026-08-01', '2026-08-31')] };

  it('is false for a visitor', () => {
    expect(cancelsLeft({ membership: null, now: NOW, confirmedKeys: new Set([key('2026-09-30', '19:00')]) }))
      .toBe(false);
  });

  it('is true while a confirmed class has not started, later today included', () => {
    expect(cancelsLeft({ membership: lapsed, now: NOW, confirmedKeys: new Set([key('2026-09-28', '19:00')]) }))
      .toBe(true);
  });

  it('is false when every confirmed class has started, or there is none', () => {
    expect(cancelsLeft({ membership: lapsed, now: NOW, confirmedKeys: new Set([key('2026-09-28', '06:00')]) }))
      .toBe(false);
    expect(cancelsLeft({ membership: lapsed, now: NOW, confirmedKeys: new Set() })).toBe(false);
  });

  it('is false for a class that starts exactly now: it has started', () => {
    expect(cancelsLeft({ membership: lapsed, now: NOW, confirmedKeys: new Set([key('2026-09-28', '07:00')]) }))
      .toBe(false);
  });

  it('is true exactly when such a card shows the X and the full legend does not show', () => {
    const later = occurrence({ classDate: '2026-09-30', startTime: '19:00' });
    const confirmedKeys = new Set([occurrenceKey(later)]);

    expect(controlState({
      occurrence: later, now: NOW, membership: lapsed, confirmedKeys,
    })).toBe('cancel');
    expect(controlsShown({ membership: lapsed, now: NOW })).toBe(false);
    expect(cancelsLeft({ membership: lapsed, now: NOW, confirmedKeys })).toBe(true);
  });

  it('is false, and does not throw, for a key that is no date and time', () => {
    expect(cancelsLeft({ membership: lapsed, now: NOW, confirmedKeys: new Set(['x|y|salsa|sala-1']) }))
      .toBe(false);
  });
});
