/**
 * The page of one course (S15; odd/tasks/course-cycles D5): the title, the
 * "Datos" section to edit its identity, the "Resumen" on the side and the
 * "Ciclos" below, where the schedule is edited. It reads the catalog, the
 * courses and the cycles, and reads them again after every change, so the page
 * shows what is stored.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useContext, useEffect, useState,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { AdminPage, Button, useAdminBar } from '../../../components';
import useBack from '../../../shared/navigation/useBack';
import BackendContext from '../../../shared/backend/BackendContext';
import { todayInLima } from '../../../shared/limaCalendar';
import useCoursesAdmin from '../composition/useCoursesAdmin';
import CourseClassDates from './CourseClassDates';
import CourseCycles, { LockNote } from './CourseCycles';
import CourseDetailEditor from './CourseDetailEditor';
import CourseDetailSummary from './CourseDetailSummary';
import { loadCoursesData, namedCourses } from './CoursesAdminData';
import {
  BACK_TO_COURSES, CONFIRM_DELETE, DELETE_QUESTION, DELETE_THIS_COURSE, LOAD_ERROR, LOADING,
  NOT_FOUND_COURSE, TITLE_DETAIL, failureMessage, lockText,
} from './coursesAdminCopy';

import './css/course-detail.css';

const LIST_PATH = '/admin/courses';

const useCourseBack = () => useBack({ to: LIST_PATH, label: BACK_TO_COURSES });

// On a phone the way back leads the frame's top bar (AdminPage's `back`), not the actions.
function BackLink() {
  const { to, label } = useCourseBack();
  if (useAdminBar()) return null;
  return <Link className="button button--ghost button--md" to={to}>{label}</Link>;
}

export default function CourseDetail({ courseId }) {
  const coursesAdmin = useCoursesAdmin();
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const navigate = useNavigate();
  const back = useCourseBack();
  const [data, setData] = useState(null);
  // The course's cancelled class dates, for the summary's next class; empty when unread.
  const [cancellations, setCancellations] = useState([]);
  // Its postponed classes, so the next class is said where it now happens.
  const [postponements, setPostponements] = useState([]);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState(null);
  // The counts of the refusal of a course with subscriptions or in packages (S9).
  const [lock, setLock] = useState(null);

  const load = useCallback(async () => {
    const [result, cancelled, postponed] = await Promise.all([
      loadCoursesData(catalog, coursesAdmin),
      coursesAdmin.listCancellations(),
      coursesAdmin.listPostponements(),
    ]);
    setCancellations(cancelled.ok ? cancelled.data.filter((c) => c.courseId === courseId) : []);
    setPostponements(postponed.ok ? postponed.data.filter((p) => p.courseId === courseId) : []);
    setFailed(!result.ok);
    if (result.ok) setData(result.data);
  }, [catalog, coursesAdmin, courseId]);

  useEffect(() => {
    if (catalog && coursesAdmin) load();
  }, [catalog, coursesAdmin, load]);

  if (!catalog || !coursesAdmin) return <AdminPage title={TITLE_DETAIL} back={back} />;
  if (failed) {
    return <AdminPage title={TITLE_DETAIL} back={back}><p role="alert">{LOAD_ERROR}</p></AdminPage>;
  }
  if (!data) return <AdminPage title={TITLE_DETAIL} back={back}><p role="status">{LOADING}</p></AdminPage>;

  const courses = namedCourses(data);
  const course = courses.find((c) => c.id === courseId);
  if (!course) {
    return (
      <AdminPage title={TITLE_DETAIL} back={back} actions={<BackLink />}>
        <p>{NOT_FOUND_COURSE}</p>
      </AdminPage>
    );
  }

  const holidays = data.holidays.map((h) => ({ day: h.day, name: h.name }));
  const now = new Date();
  const remove = async () => {
    const result = await coursesAdmin.removeCourse(course.id);
    setDeleteFailure(result.ok ? null : result);
    if (result.detail) setLock(result.detail);
    if (result.ok) navigate(LIST_PATH);
  };

  return (
    <AdminPage
      title={course.name}
      back={back}
      actions={(
        <>
          <BackLink />
          <Button variant="danger" disabled={Boolean(lock)} onClick={() => setConfirming(true)}>{DELETE_THIS_COURSE}</Button>
        </>
      )}
    >
      {lock && <LockNote>{lockText(lock)}</LockNote>}
      {confirming && !lock && (
        <div role="group" aria-label="Confirmar eliminación" className="course-detail__confirm">
          <p>{DELETE_QUESTION}</p>
          {deleteFailure && <p role="alert">{failureMessage(deleteFailure)}</p>}
          <Button variant="danger" onClick={remove}>{CONFIRM_DELETE}</Button>
        </div>
      )}
      <div className="course-detail">
        <CourseDetailEditor
          key={course.id}
          course={course}
          genres={data.genres}
          teachers={data.teachers}
          rooms={data.rooms}
          coursesAdmin={coursesAdmin}
          onSaved={load}
          onLocked={setLock}
        />
        <CourseDetailSummary
          cycles={course.cycles}
          holidays={holidays}
          now={now}
          cancellations={cancellations}
          postponements={postponements}
        />
        <CourseClassDates
          course={course}
          courses={courses}
          holidays={holidays}
          teachers={data.teachers}
          rooms={data.rooms}
          today={todayInLima(now)}
          coursesAdmin={coursesAdmin}
          onChanged={load}
        />
        <CourseCycles
          course={course}
          courses={courses}
          holidays={holidays}
          today={todayInLima(now)}
          coursesAdmin={coursesAdmin}
          onChanged={load}
        />
      </div>
    </AdminPage>
  );
}

CourseDetail.propTypes = { courseId: PropTypes.string.isRequired };
