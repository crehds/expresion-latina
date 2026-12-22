import rowsToAcademy, { sessionsOnDates } from './academyRows';

const DAYS = [
  {
    id: 'lunes', name: 'Lunes', shortName: 'Lun', weekday: 1,
  },
  {
    id: 'miercoles', name: 'Miércoles', shortName: 'Mié', weekday: 3,
  },
];
const TODAY = '2026-12-01';

const baseRows = () => ({
  genres: [
    {
      id: 'bachata', name: 'Bachata', kind: 'class', description: '', accent_color: null, position: 2,
    },
    {
      id: 'salsa', name: 'Salsa', kind: 'class', description: 'Ritmo', accent_color: '#f00', position: 1,
    },
  ],
  teachers: [
    {
      id: 'b', name: 'Beto', short_name: 'B', image_key: null, bio: '', facebook_url: null, instagram_url: 'https://i.example/b', tiktok_url: null, birth_date: '1990', achievements: [{ title: 'Copa', year: 2020 }], position: 2,
    },
    {
      id: 'a', name: 'Ana', short_name: 'A', image_key: 'ana.jpg', photo_path: 'uuid.jpg', bio: 'Hola', facebook_url: 'https://f.example/a', instagram_url: null, tiktok_url: null, birth_date: null, achievements: [], position: 1,
    },
  ],
  teacherGenres: [
    { teacher_id: 'a', genre_id: 'bachata', position: 2 },
    { teacher_id: 'a', genre_id: 'salsa', position: 1 },
    { teacher_id: 'b', genre_id: 'salsa', position: 1 },
  ],
  holidays: [{ day: '2026-12-08', name: 'Inmaculada Concepción' }],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  courses: [
    {
      id: 'c1', genre_id: 'salsa', teacher_id: 'a', room_id: 'sala-1', level: 'Básico', note: null, starts_on: '2026-11-02', ends_on: null,
    },
  ],
  courseCycles: [{
    id: 'y1', course_id: 'c1', starts_on: '2026-11-02', ends_on: null,
  }],
  cycleSlots: [
    {
      id: 's1', cycle_id: 'y1', weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
    },
  ],
});

const map = (rows) => rowsToAcademy(rows, { today: TODAY, days: DAYS });

describe('rowsToAcademy', () => {
  it('sorts genres by position and uses the id as slug', () => {
    expect(map(baseRows()).genres).toEqual([
      {
        id: 'salsa', name: 'Salsa', slug: 'salsa', kind: 'class', description: 'Ritmo', accentColor: '#f00',
      },
      {
        id: 'bachata', name: 'Bachata', slug: 'bachata', kind: 'class', description: '', accentColor: null,
      },
    ]);
  });

  it('sorts teachers by position and orders their genres by position', () => {
    const { teachers } = map(baseRows());

    expect(teachers.map((teacher) => teacher.id)).toEqual(['a', 'b']);
    expect(teachers[0]).toEqual({
      id: 'a',
      name: 'Ana',
      shortName: 'A',
      imageKey: 'ana.jpg',
      photoPath: 'uuid.jpg',
      genreIds: ['salsa', 'bachata'],
      bio: 'Hola',
      social: { facebook: 'https://f.example/a', instagram: null, tiktok: null },
      birthDate: null,
      achievements: [],
    });
    expect(teachers[1].social.instagram).toBe('https://i.example/b');
    expect(teachers[1].birthDate).toBe('1990');
  });

  it('maps holidays as day and name', () => {
    expect(map(baseRows()).holidays).toEqual([{ day: '2026-12-08', name: 'Inmaculada Concepción' }]);
  });

  it('derives one session per slot and date, cutting seconds and naming the room', () => {
    expect(map(baseRows()).sessions).toEqual([{
      id: 's1:2026-12-07',
      date: '2026-12-07',
      dayId: 'lunes',
      slotId: 't1900-2030',
      genreId: 'salsa',
      teacherId: 'a',
      level: 'Básico',
      room: 'Sala 1',
      note: null,
    }]);
  });

  it('gives a course with two weekdays one session per weekday', () => {
    const rows = baseRows();
    rows.cycleSlots.push({
      id: 's2', cycle_id: 'y1', weekday: 3, starts_at: '19:00:00', ends_at: '20:30:00',
    });

    expect(map(rows).sessions.map((session) => [session.id, session.dayId])).toEqual([
      ['s2:2026-12-02', 'miercoles'],
      ['s1:2026-12-07', 'lunes'],
    ]);
  });

  it('keeps a rehearsal with no teacher', () => {
    const rows = baseRows();
    rows.courses[0].teacher_id = null;

    expect(map(rows).sessions[0].teacherId).toBeNull();
  });

  it('leaves out a course whose only cycle starts after the week', () => {
    const rows = baseRows();
    rows.courseCycles[0].starts_on = '2026-12-09';

    expect(map(rows).sessions).toEqual([]);
  });

  it('leaves out a course whose cycle ended before today and keeps one ending on the Monday', () => {
    const rows = baseRows();
    rows.courseCycles[0].ends_on = '2026-11-30';
    expect(map(rows).sessions).toEqual([]);

    rows.courseCycles[0].ends_on = '2026-12-07';
    expect(map(rows).sessions).toHaveLength(1);
  });

  it('takes the schedule of the cycle covering each date, not of another cycle (D1)', () => {
    const rows = baseRows();
    rows.courseCycles = [
      {
        id: 'y0', course_id: 'c1', starts_on: '2026-11-02', ends_on: '2026-11-30',
      },
      {
        id: 'y1', course_id: 'c1', starts_on: '2026-12-01', ends_on: null,
      },
      {
        id: 'y2', course_id: 'c1', starts_on: '2027-01-01', ends_on: null,
      },
    ];
    rows.cycleSlots.push(
      {
        id: 's0', cycle_id: 'y0', weekday: 3, starts_at: '18:00:00', ends_at: '19:00:00',
      },
      {
        id: 's9', cycle_id: 'y2', weekday: 3, starts_at: '21:00:00', ends_at: '22:00:00',
      },
    );

    const academy = map(rows);

    expect(academy.sessions.map((session) => session.id)).toEqual(['s1:2026-12-07']);
    expect(academy.timeSlots.map((slot) => slot.id)).toEqual(['t1900-2030']);
  });

  it('derives the time slots from the sessions, earliest first', () => {
    const rows = baseRows();
    rows.cycleSlots.push(
      {
        id: 's2', cycle_id: 'y1', weekday: 3, starts_at: '18:00:00', ends_at: '19:00:00',
      },
      {
        id: 's3', cycle_id: 'y1', weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
      },
    );

    expect(map(rows).timeSlots).toEqual([
      {
        id: 't1800-1900', start: '18:00', end: '19:00', label: '18:00 - 19:00',
      },
      {
        id: 't1900-2030', start: '19:00', end: '20:30', label: '19:00 - 20:30',
      },
    ]);
  });
});

describe('rowsToAcademy, the site content (odd/tasks/site-content-db S1 S3)', () => {
  it('names the studio as the pages read it, its phone in groups', () => {
    const studio = [{
      name: 'Academia', address: 'Av. Uno 1', city: 'Lima', country: 'Perú', whatsapp: '+51987654321', email: 'hola@example.test', facebook_url: 'https://www.facebook.com/a', instagram_url: null, map_embed_url: 'https://www.google.com/maps/embed?pb=1',
    }];

    expect(map({ ...baseRows(), studio }).studio).toEqual({
      name: 'Academia',
      address: 'Av. Uno 1',
      city: 'Lima',
      country: 'Perú',
      whatsapp: '+51 987 654 321',
      email: 'hola@example.test',
      social: { facebook: 'https://www.facebook.com/a', instagram: null },
      mapEmbedUrl: 'https://www.google.com/maps/embed?pb=1',
    });
  });

  it('gives the videos in their order, each with its source and its place', () => {
    const videos = [
      {
        id: 'v2', title: 'Dos', asset_key: null, youtube_id: 'AbCdEf12345', genre_id: null, teacher_id: 'ana', position: 2,
      },
      {
        id: 'v1', title: 'Uno', asset_key: 'uno.mp4', youtube_id: null, genre_id: 'salsa', teacher_id: null, position: 1,
      },
    ];

    expect(map({ ...baseRows(), videos }).videos).toEqual([
      {
        id: 'v1', title: 'Uno', assetKey: 'uno.mp4', youtubeId: null, genreId: 'salsa', teacherId: null, position: 1,
      },
      {
        id: 'v2', title: 'Dos', assetKey: null, youtubeId: 'AbCdEf12345', genreId: null, teacherId: 'ana', position: 2,
      },
    ]);
  });

  it('gives the reviews in their order', () => {
    const reviews = [
      {
        id: 'r2', author: 'Luz', body: 'Bien', source: null, source_url: null, position: 2,
      },
      {
        id: 'r1', author: 'Ana', body: 'Muy bien', source: 'Google', source_url: 'https://g.page/a', position: 1,
      },
    ];

    expect(map({ ...baseRows(), reviews }).reviews).toEqual([
      {
        id: 'r1', author: 'Ana', text: 'Muy bien', source: 'Google', sourceUrl: 'https://g.page/a', position: 1,
      },
      {
        id: 'r2', author: 'Luz', text: 'Bien', source: null, sourceUrl: null, position: 2,
      },
    ]);
  });
});

describe('rowsToAcademy, per date (S13)', () => {
  // Monday 2026-11-30 and Tuesday 2026-12-01; the course meets on Mondays and Tuesdays.
  const DAYS_MT = [...DAYS, {
    id: 'martes', name: 'Martes', shortName: 'Mar', weekday: 2,
  }];
  const at = (rows, today) => rowsToAcademy(rows, { today, days: DAYS_MT });
  const slot = (id, cycle, weekday, start = '19:00:00') => ({
    id, cycle_id: cycle, weekday, starts_at: start, ends_at: '20:30:00',
  });
  const cycle = (id, startsOn, endsOn = null) => ({
    id, course_id: 'c1', starts_on: startsOn, ends_on: endsOn,
  });

  it('gives a cycle starting tomorrow tomorrow\'s session, with its date, and not today\'s', () => {
    const rows = baseRows();
    rows.courseCycles = [cycle('y1', '2026-12-01')];
    rows.cycleSlots = [slot('s1', 'y1', 1), slot('s2', 'y1', 2)];

    const { sessions } = at(rows, '2026-11-30');

    expect(sessions.map((session) => [session.id, session.date, session.dayId])).toEqual([
      ['s2:2026-12-01', '2026-12-01', 'martes'],
      ['s1:2026-12-07', '2026-12-07', 'lunes'],
    ]);
  });

  it('gives a cycle ending today today\'s session and not tomorrow\'s', () => {
    const rows = baseRows();
    rows.courseCycles = [cycle('y1', '2026-11-02', '2026-11-30')];
    rows.cycleSlots = [slot('s1', 'y1', 1), slot('s2', 'y1', 2)];

    expect(at(rows, '2026-11-30').sessions.map((session) => session.date)).toEqual(['2026-11-30']);
  });

  it('gives each date the slot of its own cycle when the schedule changes mid-week', () => {
    const rows = baseRows();
    rows.courseCycles = [cycle('y0', '2026-11-02', '2026-12-01'), cycle('y1', '2026-12-02')];
    rows.cycleSlots = [
      slot('o1', 'y0', 2, '18:00:00'), slot('o2', 'y0', 3, '18:00:00'), slot('n2', 'y1', 3, '20:00:00'),
    ];

    const { sessions, timeSlots } = at(rows, '2026-12-01');

    expect(sessions.map((session) => [session.date, session.slotId])).toEqual([
      ['2026-12-01', 't1800-2030'],
      ['2026-12-02', 't2000-2030'],
    ]);
    expect(timeSlots.map((entry) => entry.id)).toEqual(['t1800-2030', 't2000-2030']);
  });
});

describe('rowsToAcademy, cancelled dates (S7) and rented courses (A1)', () => {
  const cancelled = (rows, cancellations) => map({ ...rows, classCancellations: cancellations });

  it('drops the session of a cancelled date, matching course, date and start', () => {
    const rows = baseRows();
    const out = cancelled(rows, [{ course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00' }]);
    expect(out.sessions).toEqual([]);
    expect(out.timeSlots).toEqual([]);
  });

  it('keeps sessions of another course, date or start', () => {
    const rows = baseRows();
    const out = cancelled(rows, [
      { course_id: 'other', date: '2026-12-07', starts_at: '19:00:00' },
      { course_id: 'c1', date: '2026-12-14', starts_at: '19:00:00' },
      { course_id: 'c1', date: '2026-12-07', starts_at: '18:00:00' },
    ]);
    expect(out.sessions.map((session) => session.id)).toEqual(['s1:2026-12-07']);
  });

  it('gives sessions no isRented flag even when the course row still carries is_rented', () => {
    const rows = baseRows();
    rows.courses[0].is_rented = true;
    expect(map(rows).sessions[0]).not.toHaveProperty('isRented');
  });

  describe('rental blocks (S9)', () => {
    const block = (over = {}) => ({
      room_id: 'sala-1', date: '2026-12-02', starts_at: '10:00:00', ends_at: '12:00:00', title: null, ...over,
    });
    const withBlocks = (blocks) => map({ ...baseRows(), rentalBlocks: blocks });

    it('maps a block to its day, HH:MM times and room name, never to a session', () => {
      const out = withBlocks([block(), block({
        date: '2026-12-02', starts_at: '13:30:00', ends_at: '15:00:00', title: 'Profesor invitado: Ana',
      })]);
      expect(out.rentalBlocks).toEqual([
        {
          id: 'sala-1:2026-12-02:10:00',
          date: '2026-12-02',
          dayId: 'miercoles',
          start: '10:00',
          end: '12:00',
          room: 'Sala 1',
          title: null,
        },
        {
          id: 'sala-1:2026-12-02:13:30',
          date: '2026-12-02',
          dayId: 'miercoles',
          start: '13:30',
          end: '15:00',
          room: 'Sala 1',
          title: 'Profesor invitado: Ana',
        },
      ]);
      expect(out.sessions.map((session) => session.id)).toEqual(['s1:2026-12-07']);
      expect(out.timeSlots.map((slot) => slot.id)).toEqual(['t1900-2030']);
    });

    it('keeps only the dates the schedule covers (today and the seven after)', () => {
      const out = withBlocks([
        block({ date: '2026-11-30' }), block({ date: '2026-12-01' }), block({ date: '2026-12-08' }), block({ date: '2026-12-09' }),
      ]);
      expect(out.rentalBlocks.map((b) => b.date)).toEqual(['2026-12-01', '2026-12-08']);
    });

    it('is an empty list when the catalog has no blocks', () => {
      expect(map(baseRows()).rentalBlocks).toEqual([]);
    });
  });

  it('behaves as before when no cancellations are given', () => {
    const withNone = map({ ...baseRows(), classCancellations: [] });
    expect(withNone.sessions).toEqual(map(baseRows()).sessions);
  });
});

describe('rowsToAcademy, teacher replacements (odd/tasks/teacher-replacements S4)', () => {
  const replaced = (replacements) => map({ ...baseRows(), classReplacements: replacements });

  it('names the replacement of the class with the same course, date and start, keeping the titular', () => {
    const out = replaced([{
      course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00', teacher_id: 'b',
    }]);
    expect(out.sessions).toHaveLength(1);
    expect(out.sessions[0]).toMatchObject({ teacherId: 'a', replacementTeacherId: 'b' });
  });

  it('leaves a class of another course, date or start as it was', () => {
    const before = map(baseRows()).sessions;
    const out = replaced([
      {
        course_id: 'other', date: '2026-12-07', starts_at: '19:00:00', teacher_id: 'b',
      },
      {
        course_id: 'c1', date: '2026-12-14', starts_at: '19:00:00', teacher_id: 'b',
      },
      {
        course_id: 'c1', date: '2026-12-07', starts_at: '18:00:00', teacher_id: 'b',
      },
    ]);
    expect(out.sessions).toEqual(before);
  });
});

describe('rowsToAcademy, single classes (delivery 5)', () => {
  const OFFER = {
    id: 'k1',
    name: 'Taller de giros',
    genre_id: 'salsa',
    teacher_id: 'a',
    day: '2026-12-12',
    starts_at: '19:00:00',
    ends_at: '21:00:00',
    price: '35.00',
    places: 20,
    places_left: 2,
  };
  const academy = (extra) => rowsToAcademy(
    { ...baseRows(), ...extra },
    { today: TODAY, days: DAYS },
  );

  it('shapes every offer, also the ones beyond the eight days (each has its own page)', () => {
    const later = { ...OFFER, id: 'k2', day: '2027-02-01' };
    const { singleClasses } = academy({ singleClassOffers: [OFFER, later] });
    expect(singleClasses).toHaveLength(2);
    expect(singleClasses[0]).toEqual({
      id: 'k1',
      name: 'Taller de giros',
      genreId: 'salsa',
      teacherId: 'a',
      date: '2026-12-12',
      start: '19:00',
      end: '21:00',
      price: 35,
      places: 20,
      placesLeft: 2,
      movedFrom: null,
    });
  });

  it('says when a postponed class was before', () => {
    const { singleClasses } = academy({
      singleClassOffers: [{
        ...OFFER, moved_from_day: '2026-12-10', moved_from_starts_at: '20:00:00', moved_from_ends_at: '22:00:00',
      }],
    });
    expect(singleClasses[0].movedFrom).toEqual({ date: '2026-12-10', start: '20:00', end: '22:00' });
  });

  it('keeps the cancelled ones apart, for their own page', () => {
    const { singleClasses, cancelledSingleClasses } = academy({
      cancelledSingleClasses: [{
        id: 'k3', name: 'Taller', day: '2026-12-12', starts_at: '19:00:00', ends_at: '21:00:00',
      }],
    });
    expect(singleClasses).toEqual([]);
    expect(cancelledSingleClasses).toEqual([{
      id: 'k3', name: 'Taller', date: '2026-12-12', start: '19:00', end: '21:00',
    }]);
  });

  it('is an empty list without the view, and leaves every other part of the content as it was', () => {
    const without = academy({});
    const withOffers = academy({ singleClassOffers: [OFFER] });
    expect(without.singleClasses).toEqual([]);
    const { singleClasses, ...rest } = withOffers;
    const { singleClasses: none, ...before } = without;
    expect(rest).toEqual(before);
    expect(Object.keys(without).sort()).toEqual(
      ['cancelledSingleClasses', 'genres', 'holidays', 'rentalBlocks', 'reviews', 'sessions', 'singleClasses', 'studio', 'teachers', 'timeSlots', 'videos'],
    );
  });
});

describe('sessionsOnDates (any date, for the rentals form)', () => {
  it('builds the sessions and time slots of dates far past the public week', () => {
    const out = sessionsOnDates(baseRows(), { dates: ['2027-03-01', '2027-03-02'], days: DAYS });
    expect(out.sessions.map((session) => session.id)).toEqual(['s1:2027-03-01']);
    expect(out.timeSlots).toEqual([{
      id: 't1900-2030', start: '19:00', end: '20:30', label: '19:00 - 20:30',
    }]);
  });

  it('leaves out a cancelled date', () => {
    const rows = { ...baseRows(), classCancellations: [{ course_id: 'c1', date: '2027-03-01', starts_at: '19:00:00' }] };
    expect(sessionsOnDates(rows, { dates: ['2027-03-01'], days: DAYS })).toEqual({ sessions: [], timeSlots: [] });
  });

  it('gives rowsToAcademy the same sessions for the same dates', () => {
    const dates = ['2026-12-01', '2026-12-07', '2026-12-08'];
    const { sessions, timeSlots } = sessionsOnDates(baseRows(), { dates, days: DAYS });
    const academy = map(baseRows());
    expect(sessions).toEqual(academy.sessions);
    expect(timeSlots).toEqual(academy.timeSlots);
  });
});

describe('sessionsOnDates with a postponed class', () => {
  // Monday 7 Dec 19:00 moves to Wednesday 9 Dec 13:00-14:30.
  const move = {
    id: 'p1', course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00', new_date: '2026-12-09', new_starts_at: '13:00:00', new_ends_at: '14:30:00',
  };
  const withMove = (extra = {}) => ({ ...baseRows(), classPostponements: [move], ...extra });
  const dates = ['2026-12-07', '2026-12-09'];

  it('frees the original date and puts the class on its new date, time and room', () => {
    const { sessions, timeSlots } = sessionsOnDates(withMove(), { dates, days: DAYS });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      id: 's1:2026-12-07:moved', date: '2026-12-09', dayId: 'miercoles', slotId: 't1300-1430', room: 'Sala 1', postponedFrom: { date: '2026-12-07', startsAt: '19:00' },
    });
    expect(timeSlots.map((slot) => slot.id)).toEqual(['t1300-1430']);
  });

  it('keeps the original, marked movedTo, when asked (the public schedule)', () => {
    const { sessions } = sessionsOnDates(withMove(), { dates, days: DAYS, keepMoved: true });
    expect(sessions.find((s) => s.date === '2026-12-07').movedTo)
      .toEqual({ date: '2026-12-09', startsAt: '13:00', endsAt: '14:30' });
    expect(sessions.find((s) => s.date === '2026-12-09').postponedFrom.date).toBe('2026-12-07');
  });

  it('shows the moved class on its new date even when the original is out of the window', () => {
    const { sessions } = sessionsOnDates(withMove(), { dates: ['2026-12-09'], days: DAYS });
    expect(sessions.map((s) => s.id)).toEqual(['s1:2026-12-07:moved']);
  });

  it('a replacement of the original class follows the moved class', () => {
    const rows = withMove({
      classReplacements: [{
        course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00', teacher_id: 'b',
      }],
    });
    const { sessions } = sessionsOnDates(rows, { dates, days: DAYS });
    expect(sessions[0].replacementTeacherId).toBe('b');
  });

  it('a cancellation still leaves the schedule and drops the moved class', () => {
    const rows = withMove({ classCancellations: [{ course_id: 'c1', date: '2026-12-07', starts_at: '19:00:00' }] });
    expect(sessionsOnDates(rows, { dates, days: DAYS }).sessions).toEqual([]);
  });
});
