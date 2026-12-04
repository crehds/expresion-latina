import { groupSlots, ungroupSlots, slotGroupProblems } from './slotGroups';

const row = (weekday, startsAt, endsAt) => ({ weekday, startsAt, endsAt });

describe('groupSlots', () => {
  it('groups Mon, Wed, Fri 19:00-20:30 into one row, Monday first', () => {
    expect(groupSlots([row(5, '19:00', '20:30'), row(1, '19:00', '20:30'), row(3, '19:00', '20:30')]))
      .toEqual([{ startsAt: '19:00', endsAt: '20:30', weekdays: [1, 3, 5] }]);
  });

  it('keeps different time ranges apart, ordered by start then end', () => {
    expect(groupSlots([row(2, '20:00', '21:00'), row(1, '18:00', '19:00'), row(0, '18:00', '18:30')]))
      .toEqual([
        { startsAt: '18:00', endsAt: '18:30', weekdays: [0] },
        { startsAt: '18:00', endsAt: '19:00', weekdays: [1] },
        { startsAt: '20:00', endsAt: '21:00', weekdays: [2] },
      ]);
  });

  it('puts Sunday last and cuts HH:MM:SS', () => {
    expect(groupSlots([row(0, '19:00:00', '20:30:00'), row(6, '19:00', '20:30')]))
      .toEqual([{ startsAt: '19:00', endsAt: '20:30', weekdays: [6, 0] }]);
  });
});

describe('ungroupSlots', () => {
  it('returns one row per weekday, Monday first then by start, dropping empty groups', () => {
    expect(ungroupSlots([
      { startsAt: '20:00', endsAt: '21:00', weekdays: [1] },
      { startsAt: '18:00', endsAt: '19:00', weekdays: [0, 1] },
      { startsAt: '10:00', endsAt: '11:00', weekdays: [] },
    ])).toEqual([
      row(1, '18:00', '19:00'), row(1, '20:00', '21:00'), row(0, '18:00', '19:00'),
    ]);
  });

  it('round-trips the set of rows', () => {
    const rows = [row(1, '19:00', '20:30'), row(3, '19:00', '20:30'), row(3, '21:00', '22:00')];
    expect(ungroupSlots(groupSlots(rows))).toEqual(rows);
  });
});

describe('slotGroupProblems', () => {
  const ok = { startsAt: '19:00', endsAt: '20:30', weekdays: [1] };

  it('reports nothing for a valid set', () => {
    expect(slotGroupProblems([ok, { ...ok, startsAt: '21:00', endsAt: '22:00' }])).toEqual([]);
  });

  it('flags a group without weekday', () => {
    expect(slotGroupProblems([{ ...ok, weekdays: [] }])).toEqual([{ index: 0, problem: 'no-weekday' }]);
  });

  it('flags an end that is not after the start', () => {
    expect(slotGroupProblems([{ ...ok, endsAt: '19:00' }])).toEqual([{ index: 0, problem: 'bad-range' }]);
  });

  it('flags a weekday and start repeated across groups', () => {
    expect(slotGroupProblems([ok, { ...ok, endsAt: '21:00', weekdays: [1, 2] }]))
      .toEqual([{ index: 1, problem: 'duplicate' }]);
  });
});
