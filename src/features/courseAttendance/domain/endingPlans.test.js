import endingPlans from './endingPlans';

const slots = [{ weekday: 1, startsAt: '19:00', endsAt: '20:30' }];
const cycle = {
  id: 'y-1', startsOn: '2026-12-01', endsOn: '2026-12-31', slots,
};
const course = { endsOn: null, cycles: [cycle] };
// Mondays of December: 7, 14, 21, 28.
const run = (plan, date = '2026-12-14') => endingPlans({
  rows: [{ planId: 'a' }], plans: [{ id: 'a', cycleId: 'y-1', ...plan }], course, holidays: [{ day: '2026-12-21' }], date, startsAt: '19:00',
});

describe('endingPlans', () => {
  it('lists a plan whose last class is this one, or the next, skipping holidays', () => {
    expect(run({ firstClass: '2026-12-07', classCount: 3 })).toEqual([
      { row: { planId: 'a' }, lastDate: '2026-12-28', isLast: false }]);
    expect(run({ firstClass: '2026-12-07', classCount: 3 }, '2026-12-28')).toHaveLength(1);
  });

  it('leaves out a plan with more classes left, a class outside the plan and a missing cycle', () => {
    expect(run({ firstClass: '2026-12-07', classCount: 3 }, '2026-12-07')).toEqual([]);
    expect(run({ firstClass: '2026-12-07', classCount: 1 }, '2026-12-14')).toEqual([]);
    expect(endingPlans({
      rows: [{ planId: 'a' }], plans: [], course, holidays: [], date: '2026-12-14', startsAt: '19:00',
    })).toEqual([]);
  });

  it('treats a full plan as the whole cycle', () => {
    expect(run({ firstClass: null, classCount: null }, '2026-12-14')).toHaveLength(1);
    expect(run({ firstClass: null, classCount: null }, '2026-12-28')[0].isLast).toBe(true);
  });

  it('moves the last class past a cancelled one the plan has no agreement for (S6 D1)', () => {
    const cancellations = [{ id: 'k-14', date: '2026-12-14', startsAt: '19:00' }];
    const plan = {
      id: 'a', cycleId: 'y-1', firstClass: '2026-12-07', classCount: 2,
    };
    const ask = (agreements) => endingPlans({
      rows: [{ planId: 'a' }], plans: [plan], course, holidays: [], date: '2026-12-21', startsAt: '19:00', cancellations, agreements,
    });
    // 7, 14, 21, 28: with room for one, 14 is passed over and the plan ends on the 21st.
    expect(ask([])).toEqual([{ row: { planId: 'a' }, lastDate: '2026-12-21', isLast: true }]);
    expect(ask([{ planId: 'a', cancellationId: 'k-14' }])).toEqual([]);
  });
});
