import { monthRange, monthsOffered, groupMonth } from './teacherMonth';

const words = {
  classNameOf: (genre, level) => `${genre} · ${level}`,
  UNKNOWN_COURSE: 'Curso desconocido',
  UNKNOWN_TEACHER: 'Profesor desconocido',
};

const catalog = {
  teachers: [
    { id: 'val', name: 'Valeria', position: 1 },
    { id: 'cam', name: 'Camila', position: 2 },
    { id: 'idle', name: 'Paula', position: 3 },
  ],
  genres: [{ id: 'salsa', name: 'Salsa' }],
  courses: [{ id: 'c1', genre_id: 'salsa', level: 'Intermedio' }],
};

const course = (teacherId, date, extra = {}) => ({
  kind: 'course', courseId: 'c1', singleClassId: null, className: null, teacherId, titularId: null, replacementReason: null, date, startsAt: '19:00', endsAt: '20:00', originalDate: null, ...extra,
});
const single = (teacherId, date, startsAt, endsAt) => course(teacherId, date, {
  kind: 'single', courseId: null, singleClassId: 's1', className: 'Taller', startsAt, endsAt,
});

describe('monthsOffered and monthRange', () => {
  it('offers the previous and the current month, also across a year change', () => {
    expect(monthsOffered('2026-12-21')).toEqual(['2026-11', '2026-12']);
    expect(monthsOffered('2027-01-01')).toEqual(['2026-12', '2027-01']);
  });

  it('ranges over the whole month', () => {
    expect(monthRange('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});

describe('groupMonth', () => {
  it('counts course classes, single classes with their time and the paid cents per teacher', () => {
    const { active, idle, totals } = groupMonth({
      words,
      catalog,
      classes: [course('val', '2026-12-01'), course('val', '2026-12-03'), single('val', '2026-12-05', '19:00', '21:00')],
      payments: [{ teacherId: 'val', amount: 0.1 }, { teacherId: 'val', amount: 0.2 }],
    });

    expect(active.map((row) => row.id)).toEqual(['val']);
    expect(active[0]).toMatchObject({
      name: 'Valeria', courseCount: 2, replacedCount: 0, singleCount: 1, singleMinutes: 120, paidCents: 30,
    });
    expect(active[0].groups.map((group) => [group.name, group.classes.length]))
      .toEqual([['Salsa · Intermedio', 2], ['Taller', 1]]);
    expect(idle.map((row) => row.name)).toEqual(['Camila', 'Paula']);
    expect(totals).toEqual({
      courseCount: 2, singleCount: 1, singleMinutes: 120, paidCents: 30,
    });
  });

  it('counts a replaced class for the replacement and lists it as not counted for the titular', () => {
    const { rows } = groupMonth({
      words,
      catalog,
      payments: [],
      classes: [course('cam', '2026-12-02', { titularId: 'val' })],
    });
    const [val, cam] = rows;

    expect(cam).toMatchObject({ courseCount: 1, replacedCount: 1 });
    expect(val).toMatchObject({ courseCount: 0, replacedCount: 0 });
    expect(val.notCounted.map((item) => [item.name, item.teacherName])).toEqual([['Salsa · Intermedio', 'Camila']]);
  });

  it('keeps a teacher or course the catalog does not have', () => {
    const { active } = groupMonth({
      words,
      catalog,
      payments: [],
      classes: [course('gone', '2026-12-02', { courseId: 'zz' })],
    });

    expect(active[0]).toMatchObject({ id: 'gone', name: 'Profesor desconocido' });
    expect(active[0].groups[0].name).toBe('Curso desconocido');
  });
});
