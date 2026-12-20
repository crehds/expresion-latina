/* global vi */
// The catalog the plan editor and the person's file read in their tests: Salsa (Monday and
// Wednesday) and Bachata (Tuesday and Thursday), December 2026, with the holidays of 8, 9 and 25.
const slot = (id, cycleId, weekday) => ({
  id, cycle_id: cycleId, weekday, starts_at: '19:00:00', ends_at: '20:30:00',
});

export const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  teachers: [],
  teacherGenres: [],
  rooms: [],
  holidays: [
    { day: '2026-12-08', name: 'Inmaculada Concepción' },
    { day: '2026-12-09', name: 'Batalla de Ayacucho' },
    { day: '2026-12-25', name: 'Navidad' },
  ],
  courses: [],
  courseCycles: [],
  cycleSlots: [
    slot('s-1', 'y-1', 1), slot('s-2', 'y-1', 3),
    slot('s-3', 'y-2', 2), slot('s-4', 'y-2', 4),
  ],
};
export const COURSES = [
  {
    id: 'c-1', genreId: 'salsa', level: 'Principiantes', startsOn: '2026-11-02', endsOn: null,
  },
  {
    id: 'c-2', genreId: 'bachata', level: 'Intermedio', startsOn: '2026-11-02', endsOn: null,
  },
];
export const CYCLES = [
  {
    id: 'y-1', courseId: 'c-1', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 160,
  },
  {
    id: 'y-2', courseId: 'c-2', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 180,
  },
];

const ok = (data = null) => ({ ok: true, data });

/** The `services` a screen that reads the catalog needs (the adapters' shape). */
export const catalogServices = () => ({
  catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
  coursesAdmin: {
    listCourses: vi.fn(async () => ok(COURSES)),
    listCycles: vi.fn(async () => ok(CYCLES)),
    listCancellations: vi.fn(async () => ok([])),
    listAgreements: vi.fn(async () => ok([])),
    listPostponements: vi.fn(async () => ok([])),
    listPostponementMisses: vi.fn(async () => ok([])),
  },
});
