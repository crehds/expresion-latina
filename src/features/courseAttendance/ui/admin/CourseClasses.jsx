/**
 * The week of the academy's course classes (odd/tasks/business-model-d4-attendance S2, S3), as the
 * approved overview draws it: the week in words, three counters, a folded row per day (today
 * open, the open days kept in the URL) with the classes of the day, their teacher and their
 * counts, and the holidays that left the week without classes. Each
 * class links to its list. Without the attendance service (the backend is off) it renders nothing.
 */
import PropTypes from 'prop-types';
import { useCallback, useEffect, useState } from 'react';
import {
  Link, useLocation, useNavigate, useSearchParams,
} from 'react-router-dom';

import { dayLabel } from '../../../attendance/ui/attendanceCopy';
import useCoursesCatalog from '../../../subscriptions/ui/admin/useCoursesCatalog';
import useCourseAttendance from '../../composition/useCourseAttendance';
import { classEnded } from '../../domain/courseAttendance';
import {
  COURSE_CLASSES_ERROR, ENROLLED, HAPPENED, MAKING_UP_HERE, MARKED_ABSENCES,
  NOT_YET, NOT_YET_HAPPENED, OPEN_LIST, TODAY, UPCOMING_CLASSES, WEEK_CLASSES, holidayNote,
  CHANGED_SHEET, daySummary, openListLabel, postponedFromNote, shortDay, summaryLine, weekLine,
} from './adminAttendanceCopy';

import './css/course-attendance-admin.css';

function Counter({ term, value }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}

Counter.propTypes = {
  term: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
};

const OPEN_DAYS = 'dias';
const upcomingOf = (ofDay) => ofDay.filter((c) => !c.ended).length;
const markedAbsences = (ofDay) => ofDay.reduce((sum, c) => sum + (c.ended ? c.absences : 0), 0);
const BACK_LABEL = 'Asistencia de la semana';

export default function CourseClasses({
  from, to, today, changedCount = 0, onOpenChanged = undefined,
}) {
  const service = useCourseAttendance();
  const catalog = useCoursesCatalog();
  const [state, setState] = useState({ phase: 'loading' });
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const load = useCallback(async () => {
    const result = await service.summaries({ from, to });
    setState(result.ok ? { phase: 'ready', classes: result.data } : { phase: 'failed' });
  }, [service, from, to]);

  useEffect(() => { if (service) load(); }, [service, load]);

  if (!service || catalog.status === 'loading') return null;
  if (state.phase === 'failed' || catalog.status === 'error') {
    return <p className="text-md admin-attendance__alert" role="alert">{COURSE_CLASSES_ERROR}</p>;
  }
  if (state.phase !== 'ready') return null;

  const now = new Date();
  const courses = new Map(catalog.courses.map((c) => [c.id, c]));
  const teachers = new Map(catalog.teachers.map((t) => [t.id, t.name]));
  // A moved class is listed where and when it happens now (`shown`); its link keeps its key.
  const classes = state.classes
    .map((c) => ({
      ...c,
      shown: {
        date: c.newDate ?? c.date,
        startsAt: c.newStartsAt ?? c.startsAt,
        endsAt: c.newEndsAt ?? c.endsAt,
      },
    }))
    .map((c) => ({ ...c, ended: classEnded({ date: c.shown.date, endsAt: c.shown.endsAt, now }) }))
    .sort((a, b) => `${a.shown.date} ${a.shown.startsAt}`.localeCompare(`${b.shown.date} ${b.shown.startsAt}`));
  const days = [...new Set(classes.map((c) => c.shown.date))];
  const absences = classes.filter((c) => c.ended).reduce((sum, c) => sum + c.absences, 0);
  // The open days live in the URL, so coming back to it finds the page as it was; with none, today.
  const open = new Set(params.has(OPEN_DAYS) ? params.get(OPEN_DAYS).split(',') : [today]);
  const toggle = (day) => {
    const next = new Set(open);
    if (!next.delete(day)) next.add(day);
    const copy = new URLSearchParams(params);
    copy.set(OPEN_DAYS, [...next].sort().join(','));
    // Commas stay readable in the URL: `?dias=2026-12-07,2026-12-10`.
    navigate({ search: copy.toString().replaceAll('%2C', ',') }, { replace: true });
  };
  const holidays = catalog.holidays.map((h) => h.day).filter((d) => d >= from && d <= to).sort();

  return (
    <div className="course-classes">
      <p className="text-md">{weekLine(from, to)}</p>
      <dl className="course-classes__counters">
        <Counter term={WEEK_CLASSES} value={classes.length} />
        <Counter term={MARKED_ABSENCES} value={absences} />
        <Counter term={UPCOMING_CLASSES} value={classes.filter((c) => !c.ended).length} />
      </dl>
      {days.map((day) => {
        const heading = day === today ? `${dayLabel(day)} · ${TODAY}` : dayLabel(day);
        const ofDay = classes.filter((c) => c.shown.date === day);
        const isOpen = open.has(day);
        const listId = `course-classes-${day}`;
        return (
          <section key={day} className="course-classes__day">
            <h3 className="heading-xs course-classes__day-head">
              <button
                type="button"
                className="course-classes__toggle"
                aria-expanded={isOpen}
                aria-controls={listId}
                onClick={() => toggle(day)}
              >
                <span className="course-classes__day-name">{heading}</span>
                <span className="course-classes__day-summary">
                  {daySummary(ofDay.length, markedAbsences(ofDay), upcomingOf(ofDay))}
                </span>
                <span className="course-classes__chevron" aria-hidden="true">›</span>
              </button>
            </h3>
            <ul className="course-classes__list" id={listId} aria-label={`Clases de ${heading}`} hidden={!isOpen}>
              {ofDay.map((c) => {
                const range = `${c.shown.startsAt} a ${c.shown.endsAt}`;
                const course = courses.get(c.courseId);
                const name = course?.name ?? '';
                return (
                  <li className="course-classes__item" key={`${c.courseId} ${c.date} ${c.startsAt}`}>
                    <span className="course-classes__what">
                      <span className="course-classes__name">{`${range} · ${name}`}</span>
                      <span className="course-classes__teacher">{teachers.get(course?.teacherId)}</span>
                      <span className={`att-chip${c.ended ? '' : ' att-chip--violet'}`}>
                        {c.ended ? HAPPENED : NOT_YET_HAPPENED}
                      </span>
                      {c.newDate && <span className="att-muted">{postponedFromNote(shortDay(c.date))}</span>}
                    </span>
                    <dl>
                      <Counter term={ENROLLED} value={c.enrolled} />
                      <Counter term={MARKED_ABSENCES} value={c.ended ? c.absences : NOT_YET} />
                      <Counter term={MAKING_UP_HERE} value={c.makeups} />
                    </dl>
                    <Link
                      className="button button--secondary button--md"
                      to={`/admin/attendance/class/${c.courseId}/${c.date}/${c.startsAt}`}
                      state={{ back: { to: `${pathname}${search}`, label: BACK_LABEL } }}
                      aria-label={openListLabel(name, range)}
                    >
                      {OPEN_LIST}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {holidays.length > 0 && <p className="course-classes__note">{holidayNote(holidays)}</p>}
      <div className="course-classes__bar">
        <p>{summaryLine(classes.length, absences, classes.filter((c) => !c.ended).length)}</p>
        {changedCount > 0 && (
          <button type="button" className="attendance-changed__open" onClick={onOpenChanged}>
            {CHANGED_SHEET}
            <span className="attendance-changed__count">{changedCount}</span>
            <span aria-hidden="true">›</span>
          </button>
        )}
      </div>
    </div>
  );
}

CourseClasses.propTypes = {
  from: PropTypes.string.isRequired,
  to: PropTypes.string.isRequired,
  today: PropTypes.string.isRequired,
  changedCount: PropTypes.number,
  onOpenChanged: PropTypes.func,
};
