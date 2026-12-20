import { sessionsOnDates } from '../../catalog/domain/academyRows';
import { firstClash, occupancyOf } from './occupancy';

const DAYS = [
  { id: 'lunes', weekday: 1 },
  { id: 'miercoles', weekday: 3 },
];
// Monday 7 Dec 19:00-20:30 of Sala 1 moves to Wednesday 9 Dec 13:00-14:30.
const rows = {
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  courses: [{
    id: 'c1', genre_id: 'salsa', teacher_id: 'a', room_id: 'sala-1', level: 'Básico', note: null,
  }],
  courseCycles: [{
    id: 'y1', course_id: 'c1', starts_on: '2026-11-02', ends_on: null,
  }],
  cycleSlots: [{
    id: 's1', cycle_id: 'y1', weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
  }],
  classPostponements: [{
    id: 'p1', course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00', new_date: '2026-12-09', new_starts_at: '13:00:00', new_ends_at: '14:30:00',
  }],
};
const room = { id: 'sala-1', name: 'Sala 1' };
const clashOn = (date, startsAt, endsAt, keepMoved = false) => {
  const { sessions, timeSlots } = sessionsOnDates(rows, { dates: [date], days: DAYS, keepMoved });
  return firstClash(
    { startsAt, endsAt },
    occupancyOf({
      date, room, sessions, timeSlots, rentals: [],
    }),
  );
};

describe('a postponed class occupies its room like the database does (D3)', () => {
  it('a rental at the new time clashes with the moved class', () => {
    expect(clashOn('2026-12-09', '14:00', '15:00')?.id).toBe('s1:2026-12-07:moved');
  });

  it('a rental at the freed original slot does not clash', () => {
    expect(clashOn('2026-12-07', '19:00', '20:00')).toBeNull();
  });

  it('the original card kept for the schedule (movedTo) does not occupy the room either', () => {
    expect(clashOn('2026-12-07', '19:00', '20:00', true)).toBeNull();
  });
});
