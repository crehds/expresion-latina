import {
  absentStudents, courseAttendance, pendingAgreements, rentFigures, salonWeek, singleByGenre,
  teacherTotal,
} from './panel';
import { days } from '../../../data';

const catalog = {
  rooms: [{ id: 'room', name: 'Sala' }],
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  courses: [
    {
      id: 'c1', genre_id: 'salsa', room_id: 'room', level: 'Principiantes',
    },
    {
      id: 'c2', genre_id: 'bachata', room_id: 'room', level: null,
    },
  ],
  courseCycles: [{
    id: 'y1', course_id: 'c1', starts_on: '2026-12-01', ends_on: '2026-12-31',
  }],
  // Mondays 19:00.
  cycleSlots: [{
    id: 's1', cycle_id: 'y1', weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
  }],
  holidays: [{ day: '2026-12-25', name: 'Navidad' }],
  classCancellations: [],
  classPostponements: [],
  classReplacements: [],
  singleClassOffers: [],
};

describe('salonWeek', () => {
  const week = () => salonWeek({
    rows: catalog,
    days,
    today: '2026-12-24',
    rentals: [{
      id: 'r1', roomId: 'room', date: '2026-12-25', startsAt: '15:00', endsAt: '17:00', cancelledAt: null,
    }, {
      id: 'r2', roomId: 'room', date: '2026-12-26', startsAt: '10:00', endsAt: '11:00', cancelledAt: '2026-12-01',
    }],
    recurringRentals: [],
    cancellations: [],
  });

  it('lists seven days from today with their free ranges and hours', () => {
    const result = week();

    expect(result.map((d) => d.date)).toEqual([
      '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30',
    ]);
    expect(result[1]).toMatchObject({
      holiday: 'Navidad', classes: 0, rentals: 1, freeMinutes: 750,
    });
    expect(result[1].gaps).toEqual([
      { startsAt: '08:00', endsAt: '15:00' }, { startsAt: '17:00', endsAt: '22:30' },
    ]);
    expect(result[4]).toMatchObject({ classes: 1, rentals: 0, freeMinutes: 780 });
  });

  it('leaves a cancelled rental free', () => {
    expect(week()[2]).toMatchObject({ rentals: 0, freeMinutes: 870 });
  });
});

describe('rentFigures', () => {
  const single = (id, date, rent, extra = {}) => ({
    id, date, rent, renterId: id, roomId: 'room', startsAt: '10:00', endsAt: '11:00', cancelledAt: null, ...extra,
  });
  const figures = (data) => rentFigures({
    data: {
      rentals: [],
      recurringRentals: [],
      cancellations: [],
      rates: [],
      payments: [],
      agreements: [],
      ...data,
    },
    month: '2026-12',
    today: '2026-12-21',
  });

  it('counts the rent of the month, what was paid of it and what is owed', () => {
    const result = figures({
      rentals: [
        single('a', '2026-12-01', 100),
        single('b', '2026-12-31', 80),
        single('out', '2026-11-30', 500),
        single('gone', '2026-12-05', 500, { cancelledAt: '2026-12-01' }),
      ],
      payments: [{ rentalId: 'a', amount: 100 }, { rentalId: 'b', amount: 20 }, { rentalId: 'out', amount: 500 }],
    });

    expect(result).toEqual({
      rentCents: 18000,
      paidCents: 12000,
      refundCents: 0,
      refunds: 0,
      owedCents: 6000,
      dates: 2,
      renters: 1,
    });
  });

  it('counts the month row of a repeating rental as Lista does', () => {
    const result = figures({
      recurringRentals: [{
        id: 'w', renterId: 'x', roomId: 'room', weekdays: [1], startsAt: '10:00', endsAt: '11:00', startsOn: '2026-12-01', endsOn: null, cancelledFrom: null, monthlyRent: 200,
      }],
      payments: [{ recurringRentalId: 'w', month: '2026-12-01', amount: 50 }, { recurringRentalId: 'w', month: '2026-11-01', amount: 200 }],
    });

    expect(result).toEqual({
      rentCents: 20000,
      paidCents: 5000,
      refundCents: 0,
      refunds: 0,
      owedCents: 15000,
      dates: 4,
      renters: 1,
    });
  });

  it('collects what stayed: a cancelled rental counts and what was returned does not', () => {
    const result = figures({
      rentals: [
        single('a', '2026-12-01', 100),
        single('gone', '2026-12-05', 80, { cancelledAt: '2026-12-01' }),
        single('out', '2026-11-30', 500),
      ],
      payments: [{ rentalId: 'a', amount: 100 }, { rentalId: 'gone', amount: 80 }],
      agreements: [
        { rentalId: 'a', amount: 20 },
        { rentalId: 'gone', amount: 30 },
        { rentalId: 'gone', amount: null },
        { rentalId: 'out', amount: 500 },
        { recurringRentalId: 'w', month: '2026-12-01', amount: 5 },
        { recurringRentalId: 'w', month: '2026-11-01', amount: 500 },
      ],
    });

    // Paid 180, returned 20 + 30 + 5; a refund does not reopen the debt.
    expect(result).toEqual({
      rentCents: 10000,
      paidCents: 12500,
      refundCents: 5500,
      refunds: 3,
      owedCents: 0,
      dates: 1,
      renters: 0,
    });
  });
});

describe('teacherTotal', () => {
  it('adds the payments and counts each teacher once', () => {
    expect(teacherTotal([
      { teacherId: 't', amount: 0.1 }, { teacherId: 't', amount: 0.2 }, { teacherId: 'u', amount: 1 },
    ])).toEqual({ cents: 130, teachers: 2 });
  });
});

describe('courseAttendance', () => {
  const summary = (courseId, date, enrolled, absences, extra = {}) => ({
    courseId, date, startsAt: '19:00', endsAt: '20:30', newDate: null, newEndsAt: null, enrolled, absences, ...extra,
  });

  it('counts only the classes already ended in Lima time, lowest first', () => {
    // 20:00 in Lima on the 21st: that day's 20:30 class has not ended.
    const rows = courseAttendance({
      catalog,
      now: new Date('2026-12-22T01:00:00Z'),
      summaries: [
        summary('c1', '2026-12-07', 10, 1),
        summary('c1', '2026-12-21', 10, 10),
        summary('c2', '2026-12-07', 10, 3),
        summary('c2', '2026-12-09', 10, 0, { newDate: '2026-12-28', newEndsAt: '20:30' }),
      ],
    });

    expect(rows).toEqual([
      {
        courseId: 'c2', name: 'Bachata', classes: 1, absences: 3, percent: 70,
      },
      {
        courseId: 'c1', name: 'Salsa · Principiantes', classes: 1, absences: 1, percent: 90,
      },
    ]);
  });

  it('puts a course with nobody enrolled last, without a percentage', () => {
    const rows = courseAttendance({
      catalog,
      now: new Date('2026-12-30T01:00:00Z'),
      summaries: [summary('c1', '2026-12-07', 0, 0), summary('c2', '2026-12-07', 4, 0)],
    });

    expect(rows.map((r) => [r.courseId, r.percent])).toEqual([['c2', 100], ['c1', null]]);
  });
});

describe('absentStudents', () => {
  it('joins the courses of a person, most absences first', () => {
    const rows = absentStudents([
      {
        personId: 'a', name: 'Ana', courseId: 'c1', absences: 2, classes: 3,
      },
      {
        personId: 'a', name: 'Ana', courseId: 'c2', absences: 1, classes: 4,
      },
      {
        personId: 'b', name: 'Bea', courseId: 'c1', absences: 4, classes: 4,
      },
    ], catalog);

    expect(rows).toEqual([
      {
        personId: 'b', name: 'Bea', courses: ['Salsa · Principiantes'], absences: 4, classes: 4,
      },
      {
        personId: 'a', name: 'Ana', courses: ['Salsa · Principiantes', 'Bachata'], absences: 3, classes: 7,
      },
    ]);
  });
});

describe('singleByGenre', () => {
  it('adds, by genre, the confirmed sign-ups and who came to the classes of the month', () => {
    const one = (day, genreName, confirmed, attended) => ({
      day, genreName, confirmed, attended,
    });

    expect(singleByGenre([
      one('2026-12-05', 'Bachata', 4, 2),
      one('2026-12-12', 'Salsa', 10, 9),
      one('2026-12-19', 'Salsa', 8, 7),
      one('2026-11-28', 'Salsa', 50, 50),
    ], '2026-12')).toEqual([
      {
        genre: 'Salsa', classes: 2, signed: 18, came: 16, percent: 89,
      },
      {
        genre: 'Bachata', classes: 1, signed: 4, came: 2, percent: 50,
      },
    ]);
  });
});

describe('singleByGenre with a cancelled class', () => {
  it('leaves it out: nobody could come', () => {
    expect(singleByGenre([{
      day: '2026-12-05', genreName: 'Salsa', confirmed: 4, attended: 4, cancelledAt: '2026-12-01T15:00:00Z',
    }], '2026-12')).toEqual([]);
  });
});

describe('pendingAgreements', () => {
  // A full plan of c1 in December: a cancelled Monday needs an agreement.
  const subscriptions = [{ status: 'confirmed', plans: [{ id: 'p1', courseId: 'c1', cycleId: 'y1' }] }];
  const rows = {
    ...catalog,
    classCancellations: [{
      id: 'k1', course_id: 'c1', date: '2026-12-14', starts_at: '19:00:00',
    }],
    classPostponements: [{
      id: 'm1', course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00',
    }],
  };
  const pending = (agreements, misses = new Map([['m1', ['p1']]])) => pendingAgreements({
    rows, agreements, misses, subscriptions,
  });

  it('gives one row per course with its pending classes, the oldest first', () => {
    expect(pending([])).toEqual([{
      courseId: 'c1', name: 'Salsa · Principiantes', count: 2, dates: ['2026-12-07', '2026-12-14'], to: '/admin/courses/c1?acuerdos=2026-12-07T19:00',
    }]);
  });

  it('leaves out what has its agreement, and a course with none left', () => {
    expect(pending([{ planId: 'p1', postponementId: 'm1' }])[0])
      .toMatchObject({ count: 1, dates: ['2026-12-14'], to: '/admin/courses/c1?acuerdos=2026-12-14T19:00' });
    expect(pending([{ planId: 'p1', cancellationId: 'k1' }], new Map())).toEqual([]);
  });

  it('ignores a request that is not confirmed', () => {
    expect(pendingAgreements({
      rows, agreements: [], misses: new Map(), subscriptions: [{ ...subscriptions[0], status: 'pending' }],
    })).toEqual([]);
  });
});
