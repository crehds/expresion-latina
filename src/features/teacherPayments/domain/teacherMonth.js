/**
 * One month of payments to teachers (odd/tasks/teacher-payments S3, S4, S6, S7):
 * what each teacher taught and was paid. A class counts for the teacher who gave
 * it; for its titular it is listed as not counted. Money is in cents.
 */
import { addDays } from '../../../shared/limaCalendar';
import { toMinutes } from '../../rentals/domain/openingHours';
import { toCents } from '../../rentals/domain/rent';

/** The previous and the current month of `today` ('YYYY-MM-DD'). */
export function monthsOffered(today) {
  const current = today.slice(0, 7);
  return [addDays(`${current}-01`, -1).slice(0, 7), current];
}

export function monthRange(month) {
  const [year, number] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${days}` };
}

const byStart = (a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt);
const sum = (items, value) => items.reduce((total, item) => total + value(item), 0);
const minutesOf = (item) => toMinutes(item.endsAt) - toMinutes(item.startsAt);

/**
 * `catalog` is the catalog reader's rows; a teacher or course it lacks still shows, named by
 * `words` (`classNameOf(genre, level)`, `UNKNOWN_COURSE`, `UNKNOWN_TEACHER`).
 */
export function groupMonth({
  classes, payments, catalog, words,
}) {
  const teachers = [...catalog.teachers].sort((a, b) => a.position - b.position);
  const nameOfTeacher = (id) => teachers.find((t) => t.id === id)?.name ?? words.UNKNOWN_TEACHER;
  const courseName = (id) => {
    const course = catalog.courses.find((c) => c.id === id);
    const genre = catalog.genres.find((g) => g.id === course?.genre_id);
    return genre ? words.classNameOf(genre.name, course.level) : words.UNKNOWN_COURSE;
  };
  const nameOfClass = (item) => (item.kind === 'single' ? item.className : courseName(item.courseId));

  const known = new Set(teachers.map((t) => t.id));
  const strangers = [...classes.flatMap((c) => [c.teacherId, c.titularId]),
    ...payments.map((p) => p.teacherId)].filter((id) => id && !known.has(id));
  const ids = [...teachers.map((t) => t.id), ...new Set(strangers)];
  const order = (item) => {
    const index = catalog.courses.findIndex((c) => c.id === item.courseId);
    return index < 0 ? catalog.courses.length : index;
  };

  const rows = ids.map((id) => {
    const taught = classes.filter((c) => c.teacherId === id).sort(byStart);
    const courses = taught.filter((c) => c.kind === 'course');
    const singles = taught.filter((c) => c.kind === 'single');
    const groups = [];
    [...courses].sort((a, b) => order(a) - order(b)).concat(singles).forEach((item) => {
      const key = item.kind === 'course' ? item.courseId : `${item.singleClassId}|${item.date}`;
      let group = groups.find((g) => g.key === key);
      if (!group) {
        group = {
          key, kind: item.kind, name: nameOfClass(item), classes: [],
        };
        groups.push(group);
      }
      group.classes.push({
        ...item,
        titularName: item.titularId ? nameOfTeacher(item.titularId) : null,
        minutes: minutesOf(item),
      });
    });
    groups.forEach((group) => group.classes.sort(byStart));
    const own = payments.filter((p) => p.teacherId === id);
    return {
      id,
      name: nameOfTeacher(id),
      courseCount: courses.length,
      replacedCount: courses.filter((c) => c.titularId).length,
      singleCount: singles.length,
      singleMinutes: sum(singles, minutesOf),
      paidCents: sum(own, (p) => toCents(p.amount)),
      payments: own,
      groups,
      notCounted: classes.filter((c) => c.titularId === id && c.teacherId !== id).sort(byStart)
        .map((c) => ({ ...c, name: nameOfClass(c), teacherName: nameOfTeacher(c.teacherId) })),
    };
  });

  const hasSomething = (row) => row.groups.length > 0 || row.payments.length > 0;
  const active = rows.filter(hasSomething);
  return {
    rows,
    active,
    idle: rows.filter((row) => !hasSomething(row)),
    totals: {
      courseCount: sum(active, (r) => r.courseCount),
      singleCount: sum(active, (r) => r.singleCount),
      singleMinutes: sum(active, (r) => r.singleMinutes),
      paidCents: sum(active, (r) => r.paidCents),
    },
  };
}
