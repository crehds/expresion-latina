/**
 * The courses of the academy for the administrator (S3-S8, S12-S14): a week
 * calendar to see them and to start a new one from a clicked slot, a table of all
 * of them, and a slide-over panel with the form, the cycles and the delete
 * question. Genres, teachers, rooms, holidays and the slots come from the
 * catalog adapter; the price and the writes from the courses admin one. After
 * every change the data is read again, so the screen shows what is stored.
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';

import {
  AdminPage, Button, DataTable, SlideOver,
} from '../../../components';
// Not in the components barrel: public pages import it, and would carry the calendar library.
import WeekCalendar from '../../../components/WeekCalendar/WeekCalendar';
import { days } from '../../../data';
import BackendContext from '../../../shared/backend/BackendContext';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { weekdayOf } from '../../../shared/limaCalendar';
import useCoursesAdmin from '../composition/useCoursesAdmin';
import {
  courseEvents, courseName, fromLocalDate, holidayEvents,
} from '../domain/courseEvents';
import CourseCycles from './CourseCycles';
import CourseForm from './CourseForm';
import {
  CALENDAR_LABEL, COLUMN_COURSE, COLUMN_DATES, COLUMN_PRICE, COLUMN_SLOTS, CONFIRM_DELETE,
  DELETE_QUESTION, DELETE_THIS_COURSE, EDIT_COURSE, FIELD_TEACHER, LOAD_ERROR, LOADING,
  NEW_COURSE, NO_COURSES, NO_TEACHER, TABLE_TITLE, TITLE, errorMessage, formatPrice, summarizeSlots,
} from './coursesAdminCopy';

import './css/courses-admin.css';

const cut = (time) => time.slice(0, 5);
const HOUR_MS = 60 * 60 * 1000;

const datesText = (course) => `Del ${formatDateOnlyOrNull(course.startsOn)}${
  course.endsOn ? ` al ${formatDateOnlyOrNull(course.endsOn)}` : ''}`;

const panelNameOf = (data, id) => courseName(
  data.courses.find((c) => c.id === id),
  new Map(data.genres.map((g) => [g.id, g.name])),
);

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
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [range, setRange] = useState(null);
  const [open, setOpen] = useState(null); // { kind: 'new', prefill? } | { kind: 'edit', id }
  const [confirming, setConfirming] = useState(false);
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

  const close = () => { setOpen(null); setConfirming(false); setDeleteCode(null); };

  let body = null;
  let panel = null;
  if (catalog && coursesAdmin && failed) {
    body = <p role="alert">{LOAD_ERROR}</p>;
  } else if (catalog && coursesAdmin && !data) {
    body = <p role="status">{LOADING}</p>;
  } else if (data) {
    const genreNames = new Map(data.genres.map((g) => [g.id, g.name]));
    const teachers = new Map(data.teachers.map((t) => [t.id, t]));
    const named = data.courses.map((course) => ({
      ...course,
      name: courseName(course, genreNames),
      slots: data.courseSlots.filter((s) => s.course_id === course.id).map((s) => ({
        id: s.id, weekday: s.weekday, startsAt: cut(s.starts_at), endsAt: cut(s.ends_at),
      })),
    }));
    const holidays = data.holidays.map((h) => ({ day: h.day, name: h.name }));
    const current = open?.kind === 'edit' ? named.find((c) => c.id === open.id) : undefined;
    const events = range ? courseEvents(named, holidays, range) : [];

    const save = async ({ fields, slots }) => {
      const result = open.kind === 'edit'
        ? await coursesAdmin.updateCourse(open.id, fields)
        : await coursesAdmin.createCourse(fields, slots);
      const saved = open.kind === 'edit' && result.ok
        ? await coursesAdmin.saveSlots(open.id, slots)
        : result;
      // A partial save leaves earlier statements applied, so show what is stored.
      await load();
      if (saved.ok) close();
      return saved;
    };

    const remove = async () => {
      const result = await coursesAdmin.removeCourse(open.id);
      setDeleteCode(result.ok ? null : result.code);
      if (result.ok) { close(); await load(); }
    };

    const edit = (id) => { setConfirming(false); setDeleteCode(null); setOpen({ kind: 'edit', id }); };
    const formProps = {
      genres: data.genres,
      teachers: data.teachers,
      rooms: data.rooms,
      courses: named,
      onSubmit: save,
      onCancel: close,
    };

    body = (
      <>
        <section className="courses-admin__calendar" aria-label={CALENDAR_LABEL}>
          <WeekCalendar
            events={events}
            backgroundEvents={range ? holidayEvents(holidays, range) : []}
            onSelectSlot={(slot) => setOpen({ kind: 'new', prefill: prefillOf(slot) })}
            onSelectEvent={(id) => {
              const event = events.find((e) => e.id === id);
              if (event) edit(event.courseId);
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
                render: (course) => summarizeSlots(course.slots, days),
              },
              {
                key: 'dates',
                header: COLUMN_DATES,
                render: (course) => datesText(course),
              },
              {
                key: 'price',
                header: COLUMN_PRICE,
                align: 'end',
                render: (course) => formatPrice(course.monthlyPrice),
              },
              {
                key: 'actions',
                header: '',
                render: (course) => (
                  <Button size="sm" aria-label={`${EDIT_COURSE} ${course.name}`} onClick={() => edit(course.id)}>
                    {EDIT_COURSE}
                  </Button>
                ),
              },
            ]}
          />
        </section>
      </>
    );

    if (open?.kind === 'new') {
      panel = (
        <CourseForm
          key={open.prefill ? `${open.prefill.startsOn}-${open.prefill.slots[0].startsAt}` : 'blank'}
          startsOn={open.prefill?.startsOn}
          slots={open.prefill?.slots}
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared props
          {...formProps}
        />
      );
    } else if (current) {
      panel = (
        <>
          <CourseForm
            key={current.id}
            course={current}
            slots={current.slots}
            // eslint-disable-next-line react/jsx-props-no-spreading -- shared props
            {...formProps}
          />
          <CourseCycles
            course={current}
            slots={current.slots}
            holidays={holidays}
            coursesAdmin={coursesAdmin}
          />
          <div className="courses-admin__confirm">
            {confirming ? (
              <div role="group" aria-label="Confirmar eliminación" className="courses-admin__confirm">
                <p>{DELETE_QUESTION}</p>
                {deleteCode && <p role="alert">{errorMessage(deleteCode)}</p>}
                <Button variant="danger" onClick={remove}>{CONFIRM_DELETE}</Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirming(true)}>{DELETE_THIS_COURSE}</Button>
            )}
          </div>
        </>
      );
    }
  }

  const panelTitle = open?.kind === 'edit' && panel ? panelNameOf(data, open.id) : NEW_COURSE;
  return (
    <AdminPage
      title={TITLE}
      actions={data && (
        <Button variant="primary" onClick={() => setOpen({ kind: 'new' })}>{NEW_COURSE}</Button>
      )}
    >
      {body}
      <SlideOver open={Boolean(panel)} title={panelTitle} onClose={close}>{panel}</SlideOver>
    </AdminPage>
  );
}
