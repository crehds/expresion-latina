import { firstClash, freeGaps, occupancyOf } from './occupancy';

const timeSlots = [
  { id: 't1900-2030', start: '19:00', end: '20:30' },
  { id: 't0900-1000', start: '09:00', end: '10:00' },
];
const sessions = [
  {
    id: 's1:2026-12-07', date: '2026-12-07', slotId: 't1900-2030', room: 'Sala 1', genreId: 'salsa',
  },
  {
    id: 's2:2026-12-07', date: '2026-12-07', slotId: 't0900-1000', room: 'Sala 1', genreId: 'bachata',
  },
  {
    id: 's1:2026-12-08', date: '2026-12-08', slotId: 't1900-2030', room: 'Sala 1', genreId: 'salsa',
  },
  {
    id: 's3:2026-12-07', date: '2026-12-07', slotId: 't1900-2030', room: 'Sala 2', genreId: 'salsa',
  },
];
const rentals = [
  {
    id: 'r1', roomId: 'sala-1', date: '2026-12-07', startsAt: '12:00:00', endsAt: '14:00:00',
  },
  {
    id: 'r2', roomId: 'sala-1', date: '2026-12-08', startsAt: '12:00:00', endsAt: '14:00:00',
  },
  {
    id: 'r3', roomId: 'sala-2', date: '2026-12-07', startsAt: '12:00:00', endsAt: '14:00:00',
  },
];
const occupancy = () => occupancyOf({
  date: '2026-12-07', room: { id: 'sala-1', name: 'Sala 1' }, sessions, timeSlots, rentals,
});

describe('occupancyOf (S6)', () => {
  it('lists the classes and rentals of that date and room, sorted by start', () => {
    expect(occupancy().map(({
      kind, id, startsAt, endsAt,
    }) => [kind, id, startsAt, endsAt])).toEqual([
      ['class', 's2:2026-12-07', '09:00', '10:00'],
      ['rental', 'r1', '12:00', '14:00'],
      ['class', 's1:2026-12-07', '19:00', '20:30'],
    ]);
  });

  it('has nothing for a date with no class or rental', () => {
    expect(occupancyOf({
      date: '2026-12-09', room: { id: 'sala-1', name: 'Sala 1' }, sessions, timeSlots, rentals,
    })).toEqual([]);
  });
});

describe('firstClash (L8)', () => {
  it('returns the first item the candidate overlaps', () => {
    const clash = firstClash({ startsAt: '13:00', endsAt: '15:00' }, occupancy());
    expect(clash).toMatchObject({ kind: 'rental', id: 'r1' });
  });

  it('does not clash when ends touch', () => {
    expect(firstClash({ startsAt: '14:00', endsAt: '19:00' }, occupancy())).toBeNull();
    expect(firstClash({ startsAt: '10:00', endsAt: '12:00' }, occupancy())).toBeNull();
  });

  it('ignores the rental being edited', () => {
    expect(firstClash({ startsAt: '12:30', endsAt: '13:30' }, occupancy(), { ignoreId: 'r1' })).toBeNull();
  });
});

describe('freeGaps', () => {
  it('lists the free spans within opening hours', () => {
    expect(freeGaps(occupancy())).toEqual([
      { startsAt: '08:00', endsAt: '09:00' },
      { startsAt: '10:00', endsAt: '12:00' },
      { startsAt: '14:00', endsAt: '19:00' },
      { startsAt: '20:30', endsAt: '22:30' },
    ]);
  });

  it('gives the whole opening hours for an empty room', () => {
    expect(freeGaps([])).toEqual([{ startsAt: '08:00', endsAt: '22:30' }]);
  });

  it('gives no gap after closing time, even with classes past it', () => {
    const late = (id, startsAt, endsAt) => ({
      kind: 'class', id, startsAt, endsAt,
    });
    expect(freeGaps([late('a', '20:00', '22:40'), late('b', '22:50', '23:30')]))
      .toEqual([{ startsAt: '08:00', endsAt: '20:00' }]);
  });
});

describe('occupancyOf with cancelled rentals (S10)', () => {
  it('leaves a cancelled one-off rental out, so its hours are free', () => {
    const cancelled = { ...rentals[0], cancelledAt: '2026-12-01T10:00:00Z', cancelReason: null };
    const out = occupancyOf({
      date: '2026-12-07', room: { id: 'sala-1', name: 'Sala 1' }, sessions, timeSlots, rentals: [cancelled],
    });
    expect(out.map((item) => item.id)).toEqual(['s2:2026-12-07', 's1:2026-12-07']);
  });
});
