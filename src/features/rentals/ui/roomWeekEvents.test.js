import { weekdayOf } from '../../../shared/limaCalendar';
import { roomWeekEvents } from './roomWeekEvents';

// Week of Monday 2 to Sunday 8 February 2099; Tuesday 3 has the class.
const TUESDAY = '2099-02-03';
const THURSDAY = '2099-02-05';
const DATES = ['2099-02-02', TUESDAY, '2099-02-04', THURSDAY, '2099-02-06', '2099-02-07', '2099-02-08'];
const ROOM = { id: 'sala-1', name: 'Sala 1' };

const rows = (classCancellations = []) => ({
  rooms: [ROOM],
  genres: [{ id: 'salsa', name: 'Salsa' }],
  teachers: [{ id: 't1', name: 'Marta Díaz' }],
  courses: [{
    id: 'c1', genre_id: 'salsa', teacher_id: 't1', room_id: 'sala-1', level: null, note: null, is_rented: false,
  }],
  courseCycles: [{
    id: 'cy1', course_id: 'c1', starts_on: '2000-01-01', ends_on: null,
  }],
  cycleSlots: [{
    id: 'sl1', cycle_id: 'cy1', weekday: weekdayOf(TUESDAY), starts_at: '19:00:00', ends_at: '21:00:00',
  }],
  classCancellations,
});
const single = {
  id: 'rent1', roomId: 'sala-1', renterName: 'Ana Ruiz', date: TUESDAY, startsAt: '10:00', endsAt: '12:00',
};
const weekly = {
  id: 'rr1',
  roomId: 'sala-1',
  renterName: 'Beto Luna',
  weekdays: [weekdayOf(THURSDAY)],
  startsAt: '18:00',
  endsAt: '20:00',
  startsOn: '2099-01-01',
  endsOn: null,
};
const build = (extra = {}) => roomWeekEvents({
  rows: rows(),
  room: ROOM,
  rentals: [],
  recurringRentals: [],
  cancellations: [],
  dates: DATES,
  ...extra,
});
const hours = (event) => [event.start, event.end].map((d) => `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`);

describe('roomWeekEvents', () => {
  // A single class takes its room (L29); the public view has no room: all are in sala-1.
  it('shows a single class as a class of sala-1 on its date, named as a single class', () => {
    const offer = {
      id: 'k1', name: 'Sueltísima', genre_id: 'salsa', teacher_id: 't1', day: THURSDAY, starts_at: '16:00:00', ends_at: '17:00:00',
    };
    const event = build({ rows: { ...rows(), singleClassOffers: [offer] } })
      .find((candidate) => candidate.id === 'class-single-k1');
    expect(event).toMatchObject({ kind: 'class', title: 'Clase suelta · Sueltísima · Marta Díaz', open: null });
    expect(hours(event)).toEqual(['5 16:00', '5 17:00']);

    const otherRoom = { id: 'sala-2', name: 'Sala 2' };
    const elsewhere = build({
      rows: { ...rows(), rooms: [ROOM, otherRoom], singleClassOffers: [offer] },
      room: otherRoom,
    });
    expect(elsewhere.some((candidate) => candidate.id === 'class-single-k1')).toBe(false);
  });

  it('turns a class into an event on its real date, named with its teacher', () => {
    const [event] = build();
    expect(event).toMatchObject({ kind: 'class', title: 'Salsa · Marta Díaz', open: null });
    expect(hours(event)).toEqual(['3 19:00', '3 21:00']);
  });

  it('shows a cancelled class as cancelled, and a single rental opening its detail', () => {
    const cancelled = [{
      course_id: 'c1', date: TUESDAY, starts_at: '19:00:00',
    }];
    const events = build({ rows: rows(cancelled), rentals: [single] });
    const gone = events.find((e) => e.kind === 'cancelled');
    expect(gone.title).toBe('Salsa · Marta Díaz · Anulada');
    expect(events.filter((e) => e.kind === 'class')).toHaveLength(0);
    const rented = events.find((e) => e.kind === 'rental');
    expect(rented).toMatchObject({ title: 'Alquiler · Ana Ruiz', open: { kind: 'rental', id: 'rent1' } });
    expect(hours(rented)).toEqual(['3 10:00', '3 12:00']);
  });

  it('puts each occurrence of a repeating rental on its date and says it repeats in its text', () => {
    const events = build({
      recurringRentals: [weekly],
      cancellations: [{ recurringRentalId: 'rr1', date: THURSDAY }],
    });
    expect(events.filter((e) => e.kind === 'recurring')).toHaveLength(0);
    const [only] = build({ recurringRentals: [weekly] }).filter((e) => e.kind === 'recurring');
    expect(only.title).toBe('Alquiler · Beto Luna · Se repite cada semana');
    expect(only.open).toEqual({ kind: 'recurring', id: 'rr1' });
    expect(hours(only)).toEqual(['5 18:00', '5 20:00']);
  });

  it('leaves out the classes of another room', () => {
    const other = { id: 'sala-2', name: 'Sala 2' };
    const both = rows();
    both.rooms = [ROOM, other];
    both.courses = [...both.courses, { ...both.courses[0], id: 'c2', room_id: 'sala-2' }];
    both.courseCycles = [...both.courseCycles, { ...both.courseCycles[0], id: 'cy2', course_id: 'c2' }];
    both.cycleSlots = [...both.cycleSlots, { ...both.cycleSlots[0], id: 'sl2', cycle_id: 'cy2' }];

    expect(build({ rows: both }).filter((e) => e.kind === 'class')).toHaveLength(1);
    expect(build({ rows: both, room: other }).filter((e) => e.kind === 'class')).toHaveLength(1);
  });

  it('leaves out a cancelled rental and the rentals of another room', () => {
    const events = build({
      rentals: [{ ...single, cancelledAt: '2099-02-01T00:00:00Z' }, { ...single, id: 'other', roomId: 'sala-2' }],
    });
    expect(events.some((e) => e.kind === 'rental')).toBe(false);
  });
});
