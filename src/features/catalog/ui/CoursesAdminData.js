/**
 * What the courses screens read: the catalog (genres, teachers, rooms, holidays,
 * slots) together with the courses and their price, and the course view the
 * screens share (name and slots as `HH:MM`).
 */
import { courseName } from '../domain/courseEvents';

const cut = (time) => time.slice(0, 5);

/** Reads the catalog and the courses; resolves to `{ ok, data }` with `data.courses` set. */
export async function loadCoursesData(catalog, coursesAdmin) {
  const [content, list] = await Promise.all([catalog.loadCatalog(), coursesAdmin.listCourses()]);
  return content.ok && list.ok
    ? { ok: true, data: { ...content.data, courses: list.data } }
    : { ok: false };
}

/** Every course with its `name` and its `slots` `{ id, weekday, startsAt, endsAt }`. */
export function namedCourses(data) {
  const genreNames = new Map(data.genres.map((g) => [g.id, g.name]));
  return data.courses.map((course) => ({
    ...course,
    name: courseName(course, genreNames),
    slots: data.courseSlots.filter((s) => s.course_id === course.id).map((s) => ({
      id: s.id, weekday: s.weekday, startsAt: cut(s.starts_at), endsAt: cut(s.ends_at),
    })),
  }));
}
