// A small catalog as the public adapters read it: Salsa (Mon, Wed) and Bachata (Tue, Thu), with a
// December 2026 cycle and a January 2027 one each, a holiday on Wednesday 9 December and an open
// cycle (no end) that is never offered.
const slots = (id, weekdays, starts, ends) => weekdays.map((weekday, i) => ({
  id: `${id}-${i}`, cycle_id: id, weekday, starts_at: `${starts}:00`, ends_at: `${ends}:00`,
}));

export const rows = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  holidays: [{ day: '2026-12-09', name: 'Feriado' }],
  courses: [
    { id: 'c-salsa', genre_id: 'salsa', level: 'Principiantes' },
    { id: 'c-bachata', genre_id: 'bachata', level: 'Intermedio' },
  ],
  courseCycles: [
    {
      id: 'sal-dic', course_id: 'c-salsa', starts_on: '2026-12-01', ends_on: '2026-12-31', monthly_price: 160,
    },
    {
      id: 'sal-ene', course_id: 'c-salsa', starts_on: '2027-01-01', ends_on: '2027-01-31', monthly_price: 160,
    },
    {
      id: 'bac-dic', course_id: 'c-bachata', starts_on: '2026-12-01', ends_on: '2026-12-31', monthly_price: 180,
    },
    {
      id: 'bac-ene', course_id: 'c-bachata', starts_on: '2027-01-01', ends_on: '2027-01-31', monthly_price: 180,
    },
    {
      id: 'bac-open', course_id: 'c-bachata', starts_on: '2027-02-01', ends_on: null, monthly_price: 180,
    },
  ],
  cycleSlots: [
    ...slots('sal-dic', [1, 3], '19:00', '20:30'),
    ...slots('sal-ene', [1, 3], '19:00', '20:30'),
    ...slots('bac-dic', [2, 4], '19:00', '21:00'),
    ...slots('bac-ene', [2, 4], '19:00', '21:00'),
    ...slots('bac-open', [2, 4], '19:00', '21:00'),
  ],
};

export const packages = [
  {
    id: 'pk-sb', name: 'Salsa + Bachata', monthlyPrice: 300, courseIds: ['c-salsa', 'c-bachata'],
  },
];

// Lima is UTC-5: Monday 30 November 12:00, and Tuesday 1 December 20:00 (Bachata's first class
// started at 19:00).
export const BEFORE = new Date('2026-11-30T17:00:00Z');
export const AFTER_BACHATA_STARTED = new Date('2026-12-02T01:00:00Z');
