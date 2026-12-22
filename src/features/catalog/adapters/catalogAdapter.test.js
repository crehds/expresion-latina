import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { createCatalogAdapter } from './catalogAdapter';

const TABLES = {
  genres: [{ id: 'salsa' }],
  teachers: [{ id: 'ana' }],
  teacher_genres: [{ teacher_id: 'ana', genre_id: 'salsa' }],
  holidays: [{ day: '2026-12-08', name: 'Inmaculada Concepción' }],
  courses: [{ id: 'c1' }],
  course_cycles: [{ id: 'y1' }],
  cycle_slots: [{ id: 's1' }],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  class_cancellations: [{ course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00' }],
  class_postponements: [{
    id: 'p1', course_id: 'c1', date: '2026-12-09', starts_at: '19:00:00', new_date: '2026-12-12', new_starts_at: '13:00:00', new_ends_at: '14:30:00',
  }],
  class_replacements: [{
    course_id: 'c1', date: '2026-12-14', starts_at: '19:00:00', teacher_id: 'ana',
  }],
  rental_blocks: [{
    room_id: 'sala-1', date: '2026-12-08', starts_at: '10:00:00', ends_at: '12:00:00', title: null,
  }],
  single_class_offers: [{ id: 'k1', name: 'Taller de giros', price: 35 }],
  cancelled_single_classes: [{ id: 'k2', name: 'Bachata sensual' }],
  studio: [{ name: 'Academia' }],
  videos: [{ id: 'v1', title: 'Cómo llegar' }],
  reviews: [{ id: 'r1', author: 'Ana' }],
};

// Answers each `fetchRows(table, columns)` with the rows of that table, or
// rejects with `error` for the table named in `failOn`.
function fakeFetchRows({ failOn = null, error = Object.assign(new Error('private detail'), { status: 500 }) } = {}) {
  const requests = [];
  const fetchRows = async (table, columns) => {
    requests.push({ table, columns });
    if (table === failOn) throw error;
    return TABLES[table];
  };
  return { fetchRows, requests };
}

describe('createCatalogAdapter', () => {
  it('loads the catalog and the site content, and nothing else', async () => {
    const { fetchRows, requests } = fakeFetchRows();

    const result = await createCatalogAdapter(fetchRows).loadCatalog();

    expect(result).toEqual({
      ok: true,
      data: {
        genres: TABLES.genres,
        teachers: TABLES.teachers,
        teacherGenres: TABLES.teacher_genres,
        holidays: TABLES.holidays,
        courses: TABLES.courses,
        courseCycles: TABLES.course_cycles,
        cycleSlots: TABLES.cycle_slots,
        rooms: TABLES.rooms,
        classCancellations: TABLES.class_cancellations,
        classPostponements: TABLES.class_postponements,
        classReplacements: TABLES.class_replacements,
        rentalBlocks: TABLES.rental_blocks,
        singleClassOffers: TABLES.single_class_offers,
        cancelledSingleClasses: TABLES.cancelled_single_classes,
        studio: TABLES.studio,
        videos: TABLES.videos,
        reviews: TABLES.reviews,
      },
    });
    expect(requests.map(({ table }) => table).sort()).toEqual(Object.keys(TABLES).sort());
  });

  it('reads who replaces the teacher of a class, never the internal note anon cannot read', async () => {
    const { fetchRows, requests } = fakeFetchRows();

    await createCatalogAdapter(fetchRows).loadCatalog();

    const { columns } = requests.find((request) => request.table === 'class_replacements');
    expect(columns).toBe('course_id, date, starts_at, teacher_id');
  });

  it('reads the public rental_blocks view and no longer courses.is_rented', async () => {
    const { fetchRows, requests } = fakeFetchRows();

    await createCatalogAdapter(fetchRows).loadCatalog();

    const columnsOf = (table) => requests.find((request) => request.table === table).columns;
    expect(columnsOf('rental_blocks')).toBe('room_id, date, starts_at, ends_at, title');
    expect(columnsOf('courses')).not.toMatch(/rented/);
  });

  it('reads the single_class_offers view: the places left and the price, and no sign-up', async () => {
    const { fetchRows, requests } = fakeFetchRows();

    await createCatalogAdapter(fetchRows).loadCatalog();

    const { columns } = requests.find((request) => request.table === 'single_class_offers');
    expect(columns).toBe('id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places, places_left, moved_from_day, moved_from_starts_at, moved_from_ends_at');
  });

  it('reads the cancelled single classes by name and time, never the reason', async () => {
    const { fetchRows, requests } = fakeFetchRows();

    await createCatalogAdapter(fetchRows).loadCatalog();

    const { columns } = requests.find((request) => request.table === 'cancelled_single_classes');
    expect(columns).toBe('id, name, day, starts_at, ends_at');
  });

  it('reads the cycles with their dates, monthly price and slots, and no other price but a single-class one', async () => {
    const { fetchRows, requests } = fakeFetchRows();

    await createCatalogAdapter(fetchRows).loadCatalog();

    const columnsOf = (table) => requests.find((request) => request.table === table).columns;
    expect(columnsOf('course_cycles')).toBe('id, course_id, starts_on, ends_on, monthly_price');
    expect(columnsOf('cycle_slots')).toBe('id, cycle_id, weekday, starts_at, ends_at');
    const others = requests.filter(({ table }) => !['course_cycles', 'single_class_offers'].includes(table));
    expect(others.map(({ columns }) => columns).join(',')).not.toMatch(/price/);
  });

  // The id lets a member's agreement name its cancelled class
  // (odd/tasks/cancellation-agreements S6 D4).
  it('reads only the cancelled class id, course, date and start', async () => {
    const { fetchRows, requests } = fakeFetchRows();

    await createCatalogAdapter(fetchRows).loadCatalog();

    const columnsOf = (table) => requests.find((request) => request.table === table).columns;
    expect(columnsOf('class_cancellations')).toBe('id, course_id, date, starts_at');
    expect(columnsOf('class_postponements')).toBe('id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at');
    expect(requests.map(({ columns }) => columns).join(',')).not.toMatch(/reason|renter|monthly_rent/);
  });

  it('fails with a code and nothing of the error when one table fails', async () => {
    const { fetchRows } = fakeFetchRows({ failOn: 'courses' });

    const result = await createCatalogAdapter(fetchRows).loadCatalog();

    expect(result).toEqual({ ok: false, code: RESULT_CODES.UNKNOWN });
    expect(JSON.stringify(result)).not.toMatch(/private detail/);
  });

  it('fails as a network failure, instead of throwing, when a request gets no answer', async () => {
    const { fetchRows } = fakeFetchRows({ failOn: 'genres', error: new TypeError('Failed to fetch') });

    const result = await createCatalogAdapter(fetchRows).loadCatalog();

    expect(result).toEqual({ ok: false, code: RESULT_CODES.NETWORK });
  });

  it('does not request anything until a method runs', () => {
    const fetchRows = vi.fn();

    createCatalogAdapter(fetchRows);

    expect(fetchRows).not.toHaveBeenCalled();
  });
});
