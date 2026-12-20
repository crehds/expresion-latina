import { upcomingClassDates } from './CoursesAdminData';

describe('upcomingClassDates', () => {
  it('gives each class its start and end, as the cycle slot says', () => {
    const course = {
      id: 'c-1',
      cycles: [{
        id: 'y-1',
        startsOn: '2026-12-01',
        endsOn: '2026-12-31',
        slots: [{
          id: 's-1', weekday: 3, startsAt: '19:00', endsAt: '20:30',
        }],
      }],
    };
    expect(upcomingClassDates(course, '2026-12-02').slice(0, 2)).toEqual([
      { date: '2026-12-02', startsAt: '19:00', endsAt: '20:30' },
      { date: '2026-12-09', startsAt: '19:00', endsAt: '20:30' },
    ]);
  });
});
