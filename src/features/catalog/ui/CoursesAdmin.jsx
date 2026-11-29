/**
 * The courses of the academy for the administrator (S3-S8): the list, the form
 * to create or edit one with its weekly slots, the question before deleting, and
 * the cycles of one course. Genres, teachers, rooms, holidays and the slots come
 * from the catalog adapter; the price and the writes from the courses admin one.
 * After every change the data is read again, so the screen shows what is stored.
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';

import { days } from '../../../data';
import BackendContext from '../../../shared/backend/BackendContext';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import useCoursesAdmin from '../composition/useCoursesAdmin';
import CourseCycles from './CourseCycles';
import CourseForm from './CourseForm';
import {
  CANCEL, CONFIRM_DELETE, CYCLES, DELETE_COURSE, DELETE_QUESTION, EDIT_COURSE, LOAD_ERROR, LOADING,
  NEW_COURSE, NO_COURSES, NO_TEACHER, errorMessage, formatPrice, summarizeSlots,
} from './coursesAdminCopy';

import './css/courses-admin.css';

const cut = (time) => time.slice(0, 5);

export default function CoursesAdmin() {
  const coursesAdmin = useCoursesAdmin();
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null); // { kind: 'new' | 'edit' | 'delete' | 'cycles', id? }
  const [deleteCode, setDeleteCode] = useState(null);

  const load = useCallback(async () => {
    const [content, list] = await Promise.all([catalog.loadCatalog(), coursesAdmin.listCourses()]);
    if (content.ok && list.ok) {
      setData({ ...content.data, courses: list.data });
      setFailed(false);
    } else {
      setFailed(true);
    }
  }, [catalog, coursesAdmin]);

  useEffect(() => {
    if (catalog && coursesAdmin) load();
  }, [catalog, coursesAdmin, load]);

  if (!catalog || !coursesAdmin) return null;
  if (failed) return <p role="alert">{LOAD_ERROR}</p>;
  if (!data) return <p role="status">{LOADING}</p>;

  const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
  const genres = byId(data.genres);
  const teachers = byId(data.teachers);
  const slotsOf = (courseId) => data.courseSlots.filter((s) => s.course_id === courseId)
    .map((s) => ({
      id: s.id, weekday: s.weekday, startsAt: cut(s.starts_at), endsAt: cut(s.ends_at),
    }));
  const nameOf = (course) => `${genres.get(course.genreId)?.name ?? course.genreId}${course.level ? ` · ${course.level}` : ''}`;
  const named = data.courses.map((course) => ({
    ...course, name: nameOf(course), slots: slotsOf(course.id),
  }));
  const holidays = data.holidays.map((h) => ({ day: h.day, name: h.name }));
  const current = open?.id ? named.find((c) => c.id === open.id) : undefined;

  const save = async ({ fields, slots }) => {
    const result = open.kind === 'edit'
      ? await coursesAdmin.updateCourse(open.id, fields)
      : await coursesAdmin.createCourse(fields, slots);
    const saved = open.kind === 'edit' ? await (result.ok ? coursesAdmin.saveSlots(open.id, slots) : result) : result;
    // A partial save leaves earlier statements applied, so show what is stored.
    await load();
    if (saved.ok) setOpen(null);
    return saved;
  };

  const remove = async () => {
    const result = await coursesAdmin.removeCourse(open.id);
    setDeleteCode(result.ok ? null : result.code);
    if (result.ok) { setOpen(null); await load(); }
  };

  return (
    <div className="courses-admin">
      <button type="button" className="courses-admin__button courses-admin__button--primary" onClick={() => setOpen({ kind: 'new' })}>
        {NEW_COURSE}
      </button>
      {open?.kind === 'new' && (
        <CourseForm
          genres={data.genres}
          teachers={data.teachers}
          rooms={data.rooms}
          courses={named}
          onSubmit={save}
          onCancel={() => setOpen(null)}
        />
      )}
      {named.length === 0 && <p>{NO_COURSES}</p>}
      <ul className="courses-admin__list">
        {named.map((course) => (
          <li key={course.id} className="courses-admin__item">
            <h3 className="heading-xs courses-admin__subtitle">{course.name}</h3>
            <p>{teachers.get(course.teacherId)?.name ?? NO_TEACHER}</p>
            <p>{summarizeSlots(course.slots, days)}</p>
            <p>
              {`Del ${formatDateOnlyOrNull(course.startsOn)}${course.endsOn ? ` al ${formatDateOnlyOrNull(course.endsOn)}` : ''}`}
            </p>
            <p>{formatPrice(course.monthlyPrice)}</p>
            <div className="courses-admin__actions">
              <button type="button" className="courses-admin__button" aria-label={`${EDIT_COURSE} ${course.name}`} onClick={() => setOpen({ kind: 'edit', id: course.id })}>{EDIT_COURSE}</button>
              <button type="button" className="courses-admin__button" aria-label={`${CYCLES} ${course.name}`} onClick={() => setOpen({ kind: 'cycles', id: course.id })}>{CYCLES}</button>
              <button type="button" className="courses-admin__button" aria-label={`${DELETE_COURSE} ${course.name}`} onClick={() => { setDeleteCode(null); setOpen({ kind: 'delete', id: course.id }); }}>{DELETE_COURSE}</button>
            </div>
            {open?.id === course.id && open.kind === 'edit' && (
              <CourseForm
                course={current}
                slots={current.slots}
                genres={data.genres}
                teachers={data.teachers}
                rooms={data.rooms}
                courses={named}
                onSubmit={save}
                onCancel={() => setOpen(null)}
              />
            )}
            {open?.id === course.id && open.kind === 'cycles' && (
              <CourseCycles
                course={current}
                slots={current.slots}
                holidays={holidays}
                coursesAdmin={coursesAdmin}
              />
            )}
            {open?.id === course.id && open.kind === 'delete' && (
              <div role="group" aria-label="Confirmar eliminación">
                <p>{DELETE_QUESTION}</p>
                {deleteCode && <p role="alert">{errorMessage(deleteCode)}</p>}
                <div className="courses-admin__actions">
                  <button type="button" className="courses-admin__button courses-admin__button--primary" onClick={remove}>{CONFIRM_DELETE}</button>
                  <button type="button" className="courses-admin__button" onClick={() => setOpen(null)}>{CANCEL}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
