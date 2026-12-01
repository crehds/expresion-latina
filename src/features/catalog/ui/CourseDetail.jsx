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

import { AdminPage, Button } from '../../../components';
import BackendContext from '../../../shared/backend/BackendContext';
import { todayInLima } from '../../../shared/limaCalendar';
import useRentalsAdmin from '../../rentals/composition/useRentalsAdmin';
import useCoursesAdmin from '../composition/useCoursesAdmin';
import CourseClassDates from './CourseClassDates';
import CourseCycles from './CourseCycles';
import CourseDetailEditor from './CourseDetailEditor';
import CourseDetailSummary from './CourseDetailSummary';
import { loadCoursesData, namedCourses } from './CoursesAdminData';
import {
  BACK_TO_COURSES, CONFIRM_DELETE, DELETE_QUESTION, DELETE_THIS_COURSE, LOAD_ERROR, LOADING,
  NOT_FOUND_COURSE, TITLE_DETAIL, errorMessage,
} from './coursesAdminCopy';

import './css/course-detail.css';

const LIST_PATH = '/admin/courses';

function BackLink() {
  return <Link className="button button--ghost button--md" to={LIST_PATH}>{BACK_TO_COURSES}</Link>;
}

export default function CourseDetail({ courseId }) {
  const coursesAdmin = useCoursesAdmin();
  const rentalsAdmin = useRentalsAdmin();
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  // The renters and the agreed rents; null when unread, which hides the rent fields.
  const [rentData, setRentData] = useState(null);
  // The course's cancelled class dates, for the summary's next class; empty when unread.
  const [cancellations, setCancellations] = useState([]);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleteCode, setDeleteCode] = useState(null);

  const load = useCallback(async () => {
    const [result, renters, terms, cancelled] = await Promise.all([
      loadCoursesData(catalog, coursesAdmin),
      rentalsAdmin?.listRenters(),
      rentalsAdmin?.listRentTerms(),
      rentalsAdmin?.listCancellations(),
    ]);
    setCancellations(cancelled?.ok ? cancelled.data.filter((c) => c.courseId === courseId) : []);
    // Set together, so the editor never starts without the rent it shows.
    setRentData(renters?.ok && terms?.ok ? { renters: renters.data, terms: terms.data } : null);
    setFailed(!result.ok);
    if (result.ok) setData(result.data);
  }, [catalog, coursesAdmin, rentalsAdmin, courseId]);

  useEffect(() => {
    if (catalog && coursesAdmin) load();
  }, [catalog, coursesAdmin, load]);

  if (!catalog || !coursesAdmin) return <AdminPage title={TITLE_DETAIL} />;
  if (failed) {
    return <AdminPage title={TITLE_DETAIL}><p role="alert">{LOAD_ERROR}</p></AdminPage>;
  }
  if (!data) return <AdminPage title={TITLE_DETAIL}><p role="status">{LOADING}</p></AdminPage>;

  const courses = namedCourses(data);
  const course = courses.find((c) => c.id === courseId);
  if (!course) {
    return (
      <AdminPage title={TITLE_DETAIL} actions={<BackLink />}>
        <p>{NOT_FOUND_COURSE}</p>
      </AdminPage>
    );
  }

  const renters = rentData?.renters ?? null;
  const rentTerm = rentData?.terms.find((t) => t.courseId === course.id)?.monthlyRent ?? null;
  const holidays = data.holidays.map((h) => ({ day: h.day, name: h.name }));
  const now = new Date();
  const remove = async () => {
    const result = await coursesAdmin.removeCourse(course.id);
    setDeleteCode(result.ok ? null : result.code);
    if (result.ok) navigate(LIST_PATH);
  };

  return (
    <AdminPage
      title={course.name}
      actions={(
        <>
          <BackLink />
          <Button variant="danger" onClick={() => setConfirming(true)}>{DELETE_THIS_COURSE}</Button>
        </>
      )}
    >
      {confirming && (
        <div role="group" aria-label="Confirmar eliminación" className="course-detail__confirm">
          <p>{DELETE_QUESTION}</p>
          {deleteCode && <p role="alert">{errorMessage(deleteCode)}</p>}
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
          renters={renters}
          rentTerm={rentTerm}
          rentalsAdmin={rentalsAdmin}
        />
        <CourseDetailSummary
          cycles={course.cycles}
          holidays={holidays}
          now={now}
          cancellations={cancellations}
          rented={Boolean(course.renterId)}
          renterName={renters?.find((r) => r.id === course.renterId)?.name}
        />
        {rentalsAdmin && (
          <CourseClassDates
            course={course}
            today={todayInLima(now)}
            rentalsAdmin={rentalsAdmin}
            onChanged={load}
          />
        )}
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
