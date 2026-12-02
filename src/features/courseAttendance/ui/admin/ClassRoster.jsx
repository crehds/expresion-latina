/**
 * One class's list for the admin (odd/tasks/business-model-d4-attendance S2, S3, S5): who is
 * enrolled, who makes the class up here, and the absence of each enrolled person. An absence can
 * be marked only once the class has ended, in Lima time; a make-up row has no "Faltó". The list is
 * read again after every change, so the screen shows what is stored.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import { Link } from 'react-router-dom';

import { PageState } from '../../../../components';
import BackendContext from '../../../../shared/backend/BackendContext';
import { occurrenceKey } from '../../../attendance/domain/occurrences';
import { weekdayOf } from '../../../../shared/limaCalendar';
import { shortDate } from '../../../subscriptions/ui/person/personCopy';
import useCoursesCatalog from '../../../subscriptions/ui/admin/useCoursesCatalog';
import useCourseAttendance from '../../composition/useCourseAttendance';
import { classEnded } from '../../domain/courseAttendance';
import { classDay } from '../courseAttendanceCopy';
import courseClassKey from './classKey';
import {
  ABSENT_BUTTON, ASSUMED_ATTENDED, CONFIRMED_LABEL, FREE_PASS_ERROR, FREE_PASS_NOBODY,
  FREE_PASS_NOTE, FREE_PASS_TITLE, confirmedCount,
  BACK_TO_WEEK, CLASS_ERROR, CLASS_NOT_FOUND, ENROLLED_TITLE,
  HAPPENED, LOADING_CLASS, MAKEUPS_TITLE, MAKING_UP, MARK_AT_END, NOBODY_ENROLLED,
  NOBODY_MAKING_UP, NOT_YET_HAPPENED, STATE_ABSENT, STATE_ATTENDED, STATE_ENROLLED, UNMARKED,
  absencesMarked, dateLine, makeupOn, markLabel, markMessage, notYetNote, people, planLine,
} from './adminAttendanceCopy';

import './css/course-attendance-admin.css';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase())
  .join('');

// The end of the class the course holds on `date` at `startsAt`, or null when it holds none.
function endOf(course, date, startsAt) {
  const cycle = course?.cycles.find((c) => c.startsOn <= date && (!c.endsOn || date <= c.endsOn));
  const slot = cycle?.slots.find((s) => s.weekday === weekdayOf(date) && s.startsAt === startsAt);
  return slot?.endsAt ?? null;
}

function Row({ children, name }) {
  return (
    <li className="class-roster__row">
      <span className="class-roster__avatar" aria-hidden="true">{initials(name)}</span>
      {children}
    </li>
  );
}

Row.propTypes = { children: PropTypes.node.isRequired, name: PropTypes.string.isRequired };

export default function ClassRoster({ courseId, date, startsAt }) {
  const service = useCourseAttendance();
  const catalog = useCoursesCatalog();
  const [state, setState] = useState({ phase: 'loading' });
  const [message, setMessage] = useState('');
  const attendance = useContext(BackendContext).services?.attendance ?? null;
  const [libre, setLibre] = useState(null);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const result = await service.roster({ courseId, date, startsAt });
    if (mounted.current) setState(result.ok ? { phase: 'ready', rows: result.data } : { phase: 'failed' });
  }, [service, courseId, date, startsAt]);

  useEffect(() => {
    mounted.current = true;
    if (service) load();
    if (attendance) {
      attendance.listUpcomingConfirmations({ fromDate: date, toDate: date })
        .then((result) => { if (mounted.current) setLibre(result.ok ? result.data : 'failed'); });
    }
    return () => { mounted.current = false; };
  }, [service, load, attendance, date]);

  if (!service) return null;

  const retry = () => { setState({ phase: 'loading' }); load(); };
  if (state.phase === 'failed' || catalog.status === 'error') {
    return <PageState kind="error" message={CLASS_ERROR} onRetry={retry} />;
  }
  if (state.phase === 'loading' || catalog.status === 'loading') {
    return <PageState kind="loading" message={LOADING_CLASS} />;
  }
  const course = catalog.courses.find((c) => c.id === courseId);
  const endsAt = endOf(course, date, startsAt);
  const back = (
    <Link className="class-roster__back" to="/admin/attendance">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      {BACK_TO_WEEK}
    </Link>
  );
  if (!endsAt) {
    return (
      <>
        {back}
        <PageState kind="empty" message={CLASS_NOT_FOUND} />
      </>
    );
  }

  const ended = classEnded({ date, endsAt, now: new Date() });
  const enrolled = state.rows.filter((r) => r.kind === 'enrolled');
  const makeups = state.rows.filter((r) => r.kind === 'makeup');
  const marked = enrolled.filter((r) => r.absent).length;
  const key = courseClassKey({
    course, rooms: catalog.rooms, date, startsAt, endsAt,
  });
  const confirmed = Array.isArray(libre) ? libre.filter((r) => occurrenceKey(r) === key) : [];
  const teacher = catalog.teachers.find((t) => t.id === course.teacherId)?.name;

  const toggle = async (row) => {
    if (!ended) return;
    setMessage('');
    const request = { planId: row.planId, date, startsAt };
    const act = row.absent ? service.clearAbsence : service.markAbsence;
    const result = await act(request);
    if (result.ok) await load();
    else setMessage(markMessage(result.code));
  };

  return (
    <section className="admin-page class-roster" aria-labelledby="class-roster-title">
      {back}
      <div className="class-roster__head">
        <h2 className="heading-sm" id="class-roster-title">{course.name}</h2>
        <p className="class-roster__when">{dateLine(date, `${startsAt} a ${endsAt}`)}</p>
        {teacher && <p className="class-roster__teacher">{teacher}</p>}
        <p className="class-roster__chips">
          <span className={`att-chip${ended ? '' : ' att-chip--violet'}`}>
            {ended ? HAPPENED : NOT_YET_HAPPENED}
          </span>
          <span className="att-muted">{ended ? absencesMarked(marked) : UNMARKED}</span>
        </p>
      </div>
      {!ended && (
        <p className="class-roster__note" role="status">
          {notYetNote(classDay(date), endsAt)}
        </p>
      )}
      {message && <p className="class-roster__note class-roster__note--alert" role="alert">{message}</p>}
      <div className="class-roster__columns">
        <div className="class-roster__column">
          <section className="class-roster__section" aria-labelledby="class-roster-enrolled">
            <header className="class-roster__section-head">
              <h3 className="heading-xs" id="class-roster-enrolled">{ENROLLED_TITLE}</h3>
              <span className="class-roster__count">{people(enrolled.length)}</span>
            </header>
            {enrolled.length === 0 && <p className="class-roster__empty">{NOBODY_ENROLLED}</p>}
            {enrolled.length > 0 && (
            <>
              <p className="class-roster__help">{ended ? ASSUMED_ATTENDED : MARK_AT_END}</p>
              <ul className="class-roster__list">
                {enrolled.map((row) => (
                  <Row key={row.planId} name={row.name}>
                    <span className="class-roster__who">
                      <span>{row.name}</span>
                      <span className="class-roster__plan">{planLine(row)}</span>
                    </span>
                    {!ended && <span className="att-chip">{STATE_ENROLLED}</span>}
                    {ended && row.absent && <span className="att-chip att-chip--amber">{STATE_ABSENT}</span>}
                    {ended && !row.absent && <span className="att-chip att-chip--violet">{STATE_ATTENDED}</span>}
                    <button
                      type="button"
                      className="class-roster__mark"
                      aria-pressed={row.absent}
                      aria-disabled={!ended}
                      aria-label={markLabel(row.name)}
                      onClick={() => toggle(row)}
                    >
                      {ABSENT_BUTTON}
                    </button>
                  </Row>
                ))}
              </ul>
            </>
            )}
          </section>
          <section className="class-roster__section" aria-labelledby="class-roster-makeups">
            <header className="class-roster__section-head">
              <h3 className="heading-xs" id="class-roster-makeups">{MAKEUPS_TITLE}</h3>
              <span className="class-roster__count">{people(makeups.length)}</span>
            </header>
            {makeups.length === 0 && <p className="class-roster__empty">{NOBODY_MAKING_UP}</p>}
            {makeups.length > 0 && (
            <ul className="class-roster__list">
              {makeups.map((row) => (
                <Row key={row.planId} name={row.name}>
                  <span className="class-roster__who">
                    <span>{row.name}</span>
                    <span className="class-roster__plan">{row.missed ? makeupOn(shortDate(row.missed.date)) : ''}</span>
                  </span>
                  <span className="att-chip att-chip--violet">{ended ? STATE_ATTENDED : MAKING_UP}</span>
                </Row>
              ))}
            </ul>
            )}
          </section>
        </div>
        {attendance && (
          <div className="class-roster__column">
            <section className="class-roster__section" aria-labelledby="class-roster-free-pass">
              <header className="class-roster__section-head">
                <h3 className="heading-xs" id="class-roster-free-pass">{FREE_PASS_TITLE}</h3>
                {libre && libre !== 'failed' && (
                  <span className="class-roster__count">{confirmedCount(confirmed.length)}</span>
                )}
              </header>
              <p className="class-roster__help">{FREE_PASS_NOTE}</p>
              {libre === 'failed' && <p className="class-roster__empty" role="alert">{FREE_PASS_ERROR}</p>}
              {Array.isArray(libre) && confirmed.length === 0 && (
                <p className="class-roster__empty">{FREE_PASS_NOBODY}</p>
              )}
              {confirmed.length > 0 && (
                <ul className="class-roster__list">
                  {confirmed.map((r) => (
                    <Row key={r.memberId} name={r.fullName}>
                      <span className="class-roster__who">{r.fullName}</span>
                      <span className="att-chip">{CONFIRMED_LABEL}</span>
                    </Row>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </section>
  );
}

ClassRoster.propTypes = {
  courseId: PropTypes.string.isRequired,
  date: PropTypes.string.isRequired,
  startsAt: PropTypes.string.isRequired,
};
