import { slotClashes } from './slotClashes';

const slot = (weekday, startsAt, endsAt) => ({ weekday, startsAt, endsAt });
const other = (overrides = {}) => ({
  id: 'c-2',
  roomId: 'sala-1',
  startsOn: '2026-11-01',
  endsOn: null,
  slots: [slot(1, '19:00', '20:30')],
  ...overrides,
});
const mine = (overrides = {}) => ({
  id: 'c-1',
  roomId: 'sala-1',
  startsOn: '2026-11-30',
  endsOn: null,
  slots: [slot(1, '20:00', '21:00')],
  ...overrides,
});

describe('slotClashes', () => {
  it('reports a slot that overlaps another course in the same room, weekday and dates', () => {
    expect(slotClashes(mine(), [other()])).toEqual([
      {
        courseId: 'c-2', weekday: 1, startsAt: '20:00', endsAt: '21:00',
      },
    ]);
  });

  it('does not report slots that only touch', () => {
    expect(slotClashes(mine({ slots: [slot(1, '20:30', '21:30')] }), [other()])).toEqual([]);
  });

  it('ignores another weekday, another room and the course itself', () => {
    const others = [
      other({ slots: [slot(2, '19:00', '20:30')] }),
      other({ roomId: 'sala-2' }),
      other({ id: 'c-1' }),
    ];
    expect(slotClashes(mine(), others)).toEqual([]);
  });

  it('ignores courses whose date ranges do not meet, and treats an open end as ongoing', () => {
    expect(slotClashes(mine(), [other({ endsOn: '2026-11-29' })])).toEqual([]);
    expect(slotClashes(mine({ endsOn: '2026-12-31' }), [other({ startsOn: '2027-01-01' })])).toEqual([]);
    expect(slotClashes(mine({ endsOn: '2026-12-31' }), [other({ startsOn: '2026-12-31' })])).toHaveLength(1);
  });

  it('reports each clashing course once per slot', () => {
    const result = slotClashes(mine(), [other(), other({ id: 'c-3' })]);
    expect(result.map((clash) => clash.courseId)).toEqual(['c-2', 'c-3']);
  });
});
