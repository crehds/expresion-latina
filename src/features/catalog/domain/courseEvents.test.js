import {
  courseEvents, courseName, fromLocalDate, holidayEvents, toLocalDate,
} from './courseEvents';

// The week Monday 2026-12-21 to Sunday 2026-12-27, end exclusive, as the calendar reports it.
const WEEK = { start: new Date(2026, 11, 21), end: new Date(2026, 11, 28) };
const slots = [1, 3, 5].map((weekday) => ({ weekday, startsAt: '19:00:00', endsAt: '20:30:00' }));
// A course with one cycle; `extra` changes that cycle.
const course = (extra = {}) => ({
  id: 'c-1',
  name: 'Salsa · Básico',
  cycles: [{
    startsOn: '2026-11-02', endsOn: null, slots, ...extra,
  }],
});
const days = (events) => events.map((e) => e.start.getDate());

describe('courseEvents', () => {
  it('expands Mon, Wed and Fri 19:00-20:30 into three occurrences of the week', () => {
    const events = courseEvents([course()], [], WEEK);
    expect(days(events)).toEqual([21, 23, 25]);
    expect(events[0]).toMatchObject({
      id: 'c-1@2026-12-21', courseId: 'c-1', title: 'Salsa · Básico',
    });
    expect(events[0].start).toEqual(new Date(2026, 11, 21, 19, 0));
    expect(events[0].end).toEqual(new Date(2026, 11, 21, 20, 30));
  });

  it('skips a holiday', () => {
    const events = courseEvents([course()], [{ day: '2026-12-25', name: 'Navidad' }], WEEK);
    expect(days(events)).toEqual([21, 23]);
  });

  it('shows nothing before the cycle starts', () => {
    expect(days(courseEvents([course({ startsOn: '2026-12-23' })], [], WEEK))).toEqual([23, 25]);
  });

  it('shows nothing after the cycle ends', () => {
    expect(days(courseEvents([course({ endsOn: '2026-12-22' })], [], WEEK))).toEqual([21]);
  });

  it('shows nothing when the course starts after the visible range', () => {
    expect(courseEvents([course({ startsOn: '2027-01-04' })], [], WEEK)).toEqual([]);
  });

  it('takes each date\'s slots from the cycle covering it (D2)', () => {
    const twoCycles = {
      id: 'c-1',
      name: 'Salsa · Básico',
      cycles: [
        { startsOn: '2026-11-02', endsOn: '2026-12-22', slots },
        {
          startsOn: '2026-12-23',
          endsOn: null,
          slots: [{ weekday: 5, startsAt: '18:00:00', endsAt: '19:00:00' }],
        },
      ],
    };
    const events = courseEvents([twoCycles], [], WEEK);
    // Mon 21 from the first cycle; Wed 23 has no slot in the second; Fri 25 at its own time.
    expect(days(events)).toEqual([21, 25]);
    expect(events[1].start).toEqual(new Date(2026, 11, 25, 18, 0));
  });

  it('shows nothing for a course without cycles', () => {
    expect(courseEvents([{ id: 'c-1', name: 'Salsa', cycles: [] }], [], WEEK)).toEqual([]);
  });
});

describe('holidayEvents', () => {
  it('maps the holidays inside the range to background events', () => {
    const holidays = [{ day: '2026-12-25', name: 'Navidad' }, { day: '2027-01-01', name: 'Año Nuevo' }];
    const events = holidayEvents(holidays, WEEK);
    expect(events).toEqual([{
      id: 'holiday-2026-12-25',
      title: 'Navidad',
      start: new Date(2026, 11, 25),
      end: new Date(2026, 11, 26),
    }]);
  });
});

describe('courseName', () => {
  it('joins genre and level, and drops a missing level', () => {
    expect(courseName({ genreId: 'salsa', level: 'Básico' }, new Map([['salsa', 'Salsa']]))).toBe('Salsa · Básico');
    expect(courseName({ genreId: 'salsa', level: null }, new Map([['salsa', 'Salsa']]))).toBe('Salsa');
  });
});

describe('local date conversion', () => {
  it('round-trips with local getters, never UTC', () => {
    const date = toLocalDate('2026-12-21', '23:30');
    expect(date).toEqual(new Date(2026, 11, 21, 23, 30));
    expect(fromLocalDate(date)).toEqual({ date: '2026-12-21', time: '23:30' });
  });
});
