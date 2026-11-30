/**
 * The courses of the academy for the administrator (S3-S8, S12-S15): a week
 * calendar to see them and to start a new one from a clicked slot, a table of all
 * of them, and a slide-over panel that creates a course with the essentials and
 * opens its detail page (where it is edited). Genres, teachers, rooms, holidays
 * and the cycle slots come from the catalog adapter; the cycles, the prices and
 * the writes from the courses admin one. The table summarises each course by
 * one of its cycles (`summaryCycle`).
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';
import { useNavigate } from 'react-router-dom';

import {
  AdminPage, Button, DataTable, RowActions, SlideOver,
} from '../../../components';
// Not in the components barrel: public pages import it, and would carry the calendar library.
import WeekCalendar from '../../../components/WeekCalendar/WeekCalendar';
import { days } from '../../../data';
import BackendContext from '../../../shared/backend/BackendContext';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { todayInLima, weekdayOf } from '../../../shared/limaCalendar';
import useCoursesAdmin from '../composition/useCoursesAdmin';
import { courseEvents, fromLocalDate, holidayEvents } from '../domain/courseEvents';
import CourseQuickCreate from './CourseQuickCreate';
import { loadCoursesData, namedCourses, summaryCycle } from './CoursesAdminData';
import {
  CALENDAR_LABEL, COLUMN_COURSE, COLUMN_DATES, COLUMN_PRICE, COLUMN_SLOTS, EDIT_COURSE,
  FIELD_TEACHER, LOAD_ERROR, LOADING, NEW_COURSE, NO_COURSES, NO_TEACHER, TABLE_TITLE, TITLE,
  formatPrice, summarizeSlots,
} from './coursesAdminCopy';

import './css/courses-admin.css';

const HOUR_MS = 60 * 60 * 1000;

const datesText = (course) => `Del ${formatDateOnlyOrNull(course.startsOn)}${
  course.endsOn ? ` al ${formatDateOnlyOrNull(course.endsOn)}` : ''}`;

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
  const open = (id) => navigate(`/admin/courses/${id}`);

  let body = null;
  let panel = null;
  if (catalog && coursesAdmin && failed) {
    body = <p role="alert">{LOAD_ERROR}</p>;
  } else if (catalog && coursesAdmin && !data) {
    body = <p role="status">{LOADING}</p>;
  } else if (data) {
    const teachers = new Map(data.teachers.map((t) => [t.id, t]));
    const named = namedCourses(data);
    const holidays = data.holidays.map((h) => ({ day: h.day, name: h.name }));
    const events = range ? courseEvents(named, holidays, range) : [];
    const today = todayInLima(new Date());
    const shown = new Map(named.map((course) => [course.id, summaryCycle(course.cycles, today)]));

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
          <DataTable
            caption={TABLE_TITLE}
            rows={named}
            rowKey={(course) => course.id}
            emptyMessage={NO_COURSES}
            columns={[
              { key: 'name', header: COLUMN_COURSE },
              {
                key: 'teacher',
                header: FIELD_TEACHER,
                render: (course) => teachers.get(course.teacherId)?.name ?? NO_TEACHER,
              },
              {
                key: 'slots',
                header: COLUMN_SLOTS,
                render: (course) => summarizeSlots(shown.get(course.id)?.slots ?? [], days),
              },
              { key: 'dates', header: COLUMN_DATES, render: datesText },
              {
                key: 'price',
                header: COLUMN_PRICE,
                align: 'end',
                render: (course) => formatPrice(shown.get(course.id)?.monthlyPrice),
              },
              {
                key: 'actions',
                header: '',
                render: (course) => (
                  <RowActions>
                    <Button size="sm" aria-label={`${EDIT_COURSE} ${course.name}`} onClick={() => open(course.id)}>
                      {EDIT_COURSE}
                    </Button>
                  </RowActions>
                ),
              },
            ]}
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
        <Button variant="primary" onClick={() => setCreating({})}>{NEW_COURSE}</Button>
      )}
    >
      {body}
      <SlideOver open={Boolean(panel)} title={NEW_COURSE} onClose={close}>{panel}</SlideOver>
    </AdminPage>
  );
}
