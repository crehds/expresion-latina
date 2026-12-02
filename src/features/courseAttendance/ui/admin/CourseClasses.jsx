/**
 * The week of the academy's course classes (odd/tasks/business-model-d4-attendance S2, S3), as the
 * approved overview draws it: the week in words, three counters, the classes of each day with
 * their teacher, their counts and the pase libre confirmed for them, and the holidays that left
 * the week without classes. Each class links to its list. `libre` maps a class's identity
 * (`classKey`) to its confirmations, or is null while they are not known. Without the attendance
 * service (the backend is off) it renders nothing.
 */
import PropTypes from 'prop-types';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { dayLabel } from '../../../attendance/ui/attendanceCopy';
import useCoursesCatalog from '../../../subscriptions/ui/admin/useCoursesCatalog';
import useCourseAttendance from '../../composition/useCourseAttendance';
import { classEnded } from '../../domain/courseAttendance';
import courseClassKey from './classKey';
import {
  COURSE_CLASSES_ERROR, ENROLLED, FREE_PASS_CONFIRMED, HAPPENED, MAKING_UP_HERE, MARKED_ABSENCES,
  NOT_YET, NOT_YET_HAPPENED, OPEN_LIST, TODAY, UPCOMING_CLASSES, WEEK_CLASSES, holidayNote,
  CHANGED_SHEET, openListLabel, summaryLine, weekLine,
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

export default function CourseClasses({
  from, to, today, libre = null, changedCount = 0, onOpenChanged = undefined,
}) {
  const service = useCourseAttendance();
  const catalog = useCoursesCatalog();
  const [state, setState] = useState({ phase: 'loading' });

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
  const classes = state.classes
    .map((c) => ({ ...c, ended: classEnded({ date: c.date, endsAt: c.endsAt, now }) }))
    .sort((a, b) => `${a.date} ${a.startsAt}`.localeCompare(`${b.date} ${b.startsAt}`));
  const days = [...new Set(classes.map((c) => c.date))];
  const absences = classes.filter((c) => c.ended).reduce((sum, c) => sum + c.absences, 0);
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
        return (
          <section key={day} className="course-classes__day">
            <h3 className="heading-xs">{heading}</h3>
            <ul className="course-classes__list" aria-label={`Clases de ${heading}`}>
              {classes.filter((c) => c.date === day).map((c) => {
                const range = `${c.startsAt} a ${c.endsAt}`;
                const course = courses.get(c.courseId);
                const name = course?.name ?? '';
                const key = course && courseClassKey({ course, rooms: catalog.rooms, ...c });
                return (
                  <li className="course-classes__item" key={`${c.courseId} ${c.date} ${c.startsAt}`}>
                    <span className="course-classes__what">
                      <span className="course-classes__name">{`${range} · ${name}`}</span>
                      <span className="course-classes__teacher">{teachers.get(course?.teacherId)}</span>
                      <span className={`att-chip${c.ended ? '' : ' att-chip--violet'}`}>
                        {c.ended ? HAPPENED : NOT_YET_HAPPENED}
                      </span>
                    </span>
                    <dl>
                      <Counter term={ENROLLED} value={c.enrolled} />
                      <Counter term={MARKED_ABSENCES} value={c.ended ? c.absences : NOT_YET} />
                      <Counter term={MAKING_UP_HERE} value={c.makeups} />
                      <Counter term={FREE_PASS_CONFIRMED} value={libre ? libre.get(key) ?? 0 : '—'} />
                    </dl>
                    <Link
                      className="button button--secondary button--md"
                      to={`/admin/attendance/class/${c.courseId}/${c.date}/${c.startsAt}`}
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
  libre: PropTypes.instanceOf(Map),
  changedCount: PropTypes.number,
  onOpenChanged: PropTypes.func,
};
