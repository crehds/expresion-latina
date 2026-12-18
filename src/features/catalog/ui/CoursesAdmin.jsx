/**
 * The courses of the academy for the administrator (S3-S8, S12-S15): a week
 * calendar to see them and to start a new one from a clicked slot, a list of all
 * of them (an overview by genre, teacher or day, and the focused table of one of
 * them), and a slide-over panel that creates a
 * course with the essentials and opens its detail page (where it is edited). Genres,
 * teachers, rooms, holidays and the cycle slots come from the catalog adapter; the cycles,
 * the prices and the writes from the courses admin one. The list summarises each course
 * by one of its cycles (`summaryCycle`).
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { AdminPage, Button, SlideOver } from '../../../components';
// Not in the components barrel: public pages import it, and would carry the calendar library.
import WeekCalendar from '../../../components/WeekCalendar/WeekCalendar';
import BackendContext from '../../../shared/backend/BackendContext';
import { todayInLima, weekdayOf } from '../../../shared/limaCalendar';
import useCoursesAdmin from '../composition/useCoursesAdmin';
import { courseEvents, fromLocalDate, holidayEvents } from '../domain/courseEvents';
import CourseQuickCreate from './CourseQuickCreate';
import { loadCoursesData, namedCourses } from './CoursesAdminData';
import {
  BACK_TO_COURSES, CALENDAR_LABEL, LOAD_ERROR, LOADING, NEW_COURSE, TABLE_TITLE, TITLE,
} from './coursesAdminCopy';
import CoursesList from './CoursesList';

import './css/courses-admin.css';

const HOUR_MS = 60 * 60 * 1000;

/** The prefill of a new course from a selected stretch of calendar. */
function prefillOf({ start, end }) {
  const from = fromLocalDate(start);
  const to = fromLocalDate(end);
  return {
    startsOn: from.date,
    slots: [{
      weekday: weekdayOf(from.date),
      startsAt: from.time,
      endsAt: to.date === from.date
        ? to.time : fromLocalDate(new Date(start.getTime() + HOUR_MS)).time,
    }],
  };
}

export default function CoursesAdmin() {
  const coursesAdmin = useCoursesAdmin();
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState(null);
  const [creating, setCreating] = useState(null); // null | { prefill? }

  const load = useCallback(async () => {
    const result = await loadCoursesData(catalog, coursesAdmin);
    setData(result.ok ? result.data : null);
    setFailed(!result.ok);
  }, [catalog, coursesAdmin]);

  useEffect(() => {
    if (catalog && coursesAdmin) load();
  }, [catalog, coursesAdmin, load]);

  const close = () => setCreating(null);
  const open = (id) => navigate(`/admin/courses/${id}`, {
    state: { back: { to: location.pathname + location.search, label: BACK_TO_COURSES } },
  });

  let body = null;
  let panel = null;
  if (catalog && coursesAdmin && failed) {
    body = <p role="alert">{LOAD_ERROR}</p>;
  } else if (catalog && coursesAdmin && !data) {
    body = <p role="status">{LOADING}</p>;
  } else if (data) {
    const named = namedCourses(data);
    const holidays = data.holidays.map((h) => ({ day: h.day, name: h.name }));
    const events = range ? courseEvents(named, holidays, range) : [];
    const today = todayInLima(new Date());

    const create = async ({ fields, cycle }) => {
      const result = await coursesAdmin.createCourse(fields, cycle);
      if (result.ok) open(result.data.id);
      return result;
    };

    body = (
      <>
        <section className="courses-admin__calendar" aria-label={CALENDAR_LABEL}>
          <WeekCalendar
            events={events}
            backgroundEvents={range ? holidayEvents(holidays, range) : []}
            onSelectSlot={(slot) => setCreating({ prefill: prefillOf(slot) })}
            onSelectEvent={(id) => {
              const event = events.find((e) => e.id === id);
              if (event) open(event.courseId);
            }}
            onRangeChange={setRange}
          />
        </section>
        <section className="courses-admin__all" aria-labelledby="courses-admin-all">
          <h3 className="heading-xs courses-admin__all-title" id="courses-admin-all">{TABLE_TITLE}</h3>
          <CoursesList
            courses={named}
            genres={data.genres}
            teachers={data.teachers}
            today={today}
            onEdit={open}
          />
        </section>
      </>
    );

    if (creating) {
      panel = (
        <CourseQuickCreate
          key={creating.prefill ? `${creating.prefill.startsOn}-${creating.prefill.slots[0].startsAt}` : 'blank'}
          prefill={creating.prefill}
          genres={data.genres}
          teachers={data.teachers}
          rooms={data.rooms}
          onSubmit={create}
          onCancel={close}
        />
      );
    }
  }

  return (
    <AdminPage
      title={TITLE}
      actions={data && (
        <Button variant="primary" data-creates onClick={() => setCreating({})}>{NEW_COURSE}</Button>
      )}
    >
      {body}
      <SlideOver open={Boolean(panel)} title={NEW_COURSE} onClose={close}>{panel}</SlideOver>
    </AdminPage>
  );
}
