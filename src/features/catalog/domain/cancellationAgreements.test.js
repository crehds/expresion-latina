import {
  affectedPlans, enrolledPlans, pendingCount, skipFor,
} from './cancellationAgreements';

const SLOTS = [
  { weekday: 1, startsAt: '19:00', endsAt: '20:30' },
  { weekday: 3, startsAt: '19:00', endsAt: '20:30' },
];
// December 2026 classes: 02 07 14 16 21 23 28 30 (8, 9 and 25 are holidays).
const CYCLES = [{
  id: 'dec', startsOn: '2026-12-01', endsOn: '2026-12-31', slots: SLOTS,
}];
const HOLIDAYS = ['2026-12-08', '2026-12-09', '2026-12-25'].map((day) => ({ day }));
const at = (date, id) => ({
  id, courseId: 'salsa', date, startsAt: '19:00',
});
const CANCELLED = at('2026-12-14', 'k-14');
const plan = (id, firstClass = null, classCount = null, courseId = 'salsa') => ({
  id, courseId, cycleId: 'dec', firstClass, classCount,
});
const SUBSCRIPTIONS = [
  { personName: 'Marta', plans: [plan('marta', '2026-12-14', 6)] }, // no room: pending
  { personName: 'Ana', plans: [plan('ana', '2026-12-07', 3)] }, // room: shifts
  { personName: 'Zoe', plans: [plan('zoe')] }, // full: pending
  { personName: 'Beto', plans: [plan('beto')] }, // full, agreed
  { personName: 'Late', plans: [plan('late', '2026-12-21', 3)] }, // starts after: not affected
  { personName: 'Other', plans: [plan('other', null, null, 'bachata')] },
];
const AGREEMENTS = [{ planId: 'beto', cancellationId: 'k-14', kind: 'refund' }];

const input = (extra = {}) => ({
  cancellation: CANCELLED,
  cycles: CYCLES,
  holidays: HOLIDAYS,
  cancellations: [CANCELLED],
  agreements: AGREEMENTS,
  subscriptions: SUBSCRIPTIONS,
  ...extra,
});

describe('enrolledPlans (odd/tasks/single-class-rental-changes S5)', () => {
  const REPLACED = { ...at('2026-12-21', 'r-21') };
  const enrolled = (extra = {}) => enrolledPlans({
    replacement: REPLACED,
    cycles: CYCLES,
    holidays: HOLIDAYS,
    cancellations: [],
    agreements: [],
    subscriptions: SUBSCRIPTIONS,
    ...extra,
  });

  it('lists every plan that has the class, by name, with nobody pending', () => {
    // Ana's three classes end on the 16th; the other course is not this one's.
    expect(enrolled().map((r) => [r.personName, r.state])).toEqual([
      ['Beto', 'open'], ['Late', 'open'], ['Marta', 'open'], ['Zoe', 'open'],
    ]);
  });

  it('puts who has an agreement for this replacement first', () => {
    const agreement = {
      id: 'g-1', planId: 'zoe', replacementId: 'r-21', kind: 'makeup',
    };
    const other = {
      id: 'g-2', planId: 'marta', replacementId: 'r-7', kind: 'makeup',
    };
    const [first, ...rest] = enrolled({ agreements: [agreement, other] });
    expect(first).toEqual({
      planId: 'zoe', personName: 'Zoe', state: 'agreed', agreement,
    });
    expect(rest.map((r) => r.agreement)).toEqual([null, null, null]);
  });

  it('follows a plan that a cancelled class shifted', () => {
    // The 14th is cancelled: Ana's third class passes to the 21st.
    expect(enrolled({ cancellations: [CANCELLED] }).map((r) => r.personName)).toContain('Ana');
  });
});

describe('affectedPlans (S6 D2)', () => {
  it('lists pending first, then agreed, then shifted, by name inside each group', () => {
    expect(affectedPlans(input()).map((a) => [a.personName, a.state]))
      .toEqual([['Marta', 'pending'], ['Zoe', 'pending'], ['Beto', 'agreed'], ['Ana', 'shifted']]);
  });

  it('gives the new last date of a shifted plan and the agreement of an agreed one', () => {
    const [, , beto, ana] = affectedPlans(input());
    expect(ana).toMatchObject({ planId: 'ana', lastDate: '2026-12-21' });
    expect(beto.agreement).toEqual(AGREEMENTS[0]);
  });

  it('serves the preview: a cancellation that does not exist yet has no id', () => {
    const preview = { courseId: 'salsa', date: '2026-12-14', startsAt: '19:00' };
    const result = affectedPlans(input({
      cancellation: preview, cancellations: [], agreements: [],
    }));
    expect(result.map((a) => [a.personName, a.state]))
      .toEqual([['Beto', 'pending'], ['Marta', 'pending'], ['Zoe', 'pending'], ['Ana', 'shifted']]);
  });

  it('a class already shifted by an earlier cancellation uses up the room', () => {
    const earlier = at('2026-12-07', 'k-07');
    const result = affectedPlans(input({
      cancellations: [earlier, CANCELLED],
      subscriptions: [{ personName: 'Ana', plans: [plan('ana', '2026-12-02', 6)] }],
      agreements: [],
    }));
    // from 02: 8 classes, 6 taken, room 2: 07 and 14 both shift.
    expect(result.map((a) => a.state)).toEqual(['shifted']);
    expect(affectedPlans(input({
      cancellations: [earlier, CANCELLED],
      subscriptions: [{ personName: 'Ana', plans: [plan('ana', '2026-12-02', 7)] }],
      agreements: [],
    })).map((a) => a.state)).toEqual(['pending']); // room 1: 07 shifts, 14 stays
  });
});

describe('affectedPlans, the edges of a plan', () => {
  it('a plan whose first class is the cancelled one shifts too', () => {
    const result = affectedPlans(input({
      subscriptions: [{ personName: 'Ana', plans: [plan('ana', '2026-12-14', 3)] }],
      agreements: [],
    }));
    expect(result).toMatchObject([{ state: 'shifted', lastDate: '2026-12-23' }]);
  });
});

describe('pendingCount', () => {
  it('counts the plans still to agree', () => {
    expect(pendingCount(input())).toBe(2);
  });

  it('is 0 when nobody is affected', () => {
    expect(pendingCount(input({ subscriptions: [] }))).toBe(0);
  });
});

describe('skipFor', () => {
  it('lists the cancelled classes the plan has no agreement for', () => {
    const cancellations = [at('2026-12-07', 'k-07'), CANCELLED];
    const agreements = [{ planId: 'ana', cancellationId: 'k-07', kind: 'makeup' }];
    expect(skipFor({ cancellations, agreements, planId: 'ana' }))
      .toEqual([{ date: '2026-12-14', startsAt: '19:00' }]);
    expect(skipFor({ cancellations, agreements, planId: 'zoe' })).toHaveLength(2);
  });

  it('is empty with no cancellations', () => {
    expect(skipFor({ cancellations: [], agreements: [], planId: 'ana' })).toEqual([]);
  });
});
