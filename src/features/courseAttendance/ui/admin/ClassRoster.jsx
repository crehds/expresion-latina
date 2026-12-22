/**
 * One class's list for the admin (odd/tasks/business-model-d4-attendance S2, S3, S5): who is
 * enrolled, who makes the class up here, and the absence of each enrolled person. An absence can
 * be marked only once the class has ended, in Lima time; a make-up row has no "Faltó". The list is
 * read again after every change, so the screen shows what is stored. "Reemplazo" records who gives
 * this class instead of the titular, also once it happened (odd/tasks/teacher-replacements S3).
 * A postponed class (odd/tasks/class-postponements S2-S4, S7) is opened by its original key but
 * shown at its new date and time; each person can also be marked "Por la postergación", a mark
 * that is not an absence, and the page links to the agreements of the course.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { Link, useLocation } from 'react-router-dom';

import {
  AdminBar, Button, PageState, useAdminBar,
} from '../../../../components';
import useBack from '../../../../shared/navigation/useBack';
import { useCopyNames } from '../../../attendance/ui/MismatchList';
import useSubscriptionsAdmin from '../../../subscriptions/composition/useSubscriptionsAdmin';
import { weekdayOf } from '../../../../shared/limaCalendar';
import { COPY_NAMES } from '../../../attendance/ui/attendanceCopy';
import { shortDate } from '../../../subscriptions/ui/person/personCopy';
import useCoursesCatalog from '../../../subscriptions/ui/admin/useCoursesCatalog';
import useCoursesAdmin from '../../../catalog/composition/useCoursesAdmin';
import ClassReplacementPanel from '../../../catalog/ui/ClassReplacementPanel';
import {
  AGREEMENTS, REPLACED_CLASS, REPLACE_CLASS, REPLACE_TITLE, givenBy,
} from '../../../catalog/ui/coursesAdminCopy';
import useCourseAttendance from '../../composition/useCourseAttendance';
import { classEnded } from '../../domain/courseAttendance';
import { classDay } from '../courseAttendanceCopy';
import endingPlans from '../../domain/endingPlans';
import {
  ABSENT_BUTTON, ASSUMED_ATTENDED, COPY_ENDING_LABEL, ENDING_ERROR, ENDING_NOTE, ENDING_TITLE,
  NOBODY_ENDING,
  BACK_TO_WEEK, CLASS_ERROR, CLASS_NOT_FOUND, ENROLLED_TITLE,
  HAPPENED, LOADING_CLASS, MAKEUPS_TITLE, MAKING_UP, MARK_AT_END, NOBODY_ENROLLED,
  NOBODY_MAKING_UP, NOT_YET_HAPPENED, STATE_ABSENT, STATE_ATTENDED, STATE_ENROLLED, UNMARKED,
  ASSUMED_ATTENDED_POSTPONED, PENDING_AGREEMENT, POSTPONEMENT_BUTTON, REGISTER_AGREEMENTS,
  STATE_POSTPONEMENT_MISS, absencesMarked, agreementsLink, dateLine, endingLine, makeupOn,
  markLabel, markMessage, notYetNote, people, planLine, postponedFrom, postponedNote,
  postponementLabel, postponementMessage, postponementMisses, shortDay,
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

/** The name, linked to the person file, over `children` (the line under it). */
function Who({ row, children = null }) {
  const { pathname, search } = useLocation();
  const back = { to: pathname + search, label: 'Volver a la clase' };
  return (
    <span className="class-roster__who">
      <Link
        className="class-roster__name"
        to={`/admin/people/${encodeURIComponent(row.personId)}`}
        state={{ back }}
      >
        {row.name}
      </Link>
      {children}
    </span>
  );
}

Who.propTypes = {
  row: PropTypes.shape({ personId: PropTypes.string, name: PropTypes.string }).isRequired,
  children: PropTypes.node,
};

function Row({ children, name }) {
  return (
    <li className="class-roster__row">
      <span className="class-roster__avatar" aria-hidden="true">{initials(name)}</span>
      {children}
    </li>
  );
}

Row.propTypes = { children: PropTypes.node.isRequired, name: PropTypes.string.isRequired };

/**
 * "Por terminar su plan": who to tell to renew, with the names ready to copy. `ending` is null
 * when the plans could not be read: the section says so instead of saying nobody is finishing.
 */
function EndingSection({ ending = null }) {
  const [status, copyNames] = useCopyNames((ending ?? []).map(({ row }) => row.name));
  return (
    <section className="class-roster__section" aria-labelledby="class-roster-ending">
      <header className="class-roster__section-head">
        <h3 className="heading-xs" id="class-roster-ending">{ENDING_TITLE}</h3>
        {ending && <span className="class-roster__count">{people(ending.length)}</span>}
      </header>
      {!ending && <p className="class-roster__empty" role="alert">{ENDING_ERROR}</p>}
      {ending?.length === 0 && <p className="class-roster__empty">{NOBODY_ENDING}</p>}
      {ending?.length > 0 && (
        <>
          <p className="class-roster__help">{ENDING_NOTE}</p>
          <ul className="class-roster__list">
            {ending.map(({ row, lastDate, isLast }) => (
              <Row key={row.planId} name={row.name}>
                <Who row={row}>
                  <span className="class-roster__plan">{endingLine(row, lastDate, isLast)}</span>
                </Who>
              </Row>
            ))}
          </ul>
          <div className="class-roster__copy">
            <Button aria-label={COPY_ENDING_LABEL} onClick={copyNames}>{COPY_NAMES}</Button>
            <p className="class-roster__copy-status" role="status" aria-live="polite">{status}</p>
          </div>
        </>
      )}
    </section>
  );
}

EndingSection.propTypes = {
  ending: PropTypes.arrayOf(PropTypes.shape({
    row: PropTypes.shape({ planId: PropTypes.string, name: PropTypes.string }),
    lastDate: PropTypes.string,
    isLast: PropTypes.bool,
  })),
};

export default function ClassRoster({ courseId, date, startsAt }) {
  const service = useCourseAttendance();
  const catalog = useCoursesCatalog();
  const [state, setState] = useState({ phase: 'loading' });
  const [message, setMessage] = useState('');
  const origin = useBack({ to: '/admin/attendance', label: BACK_TO_WEEK });
  const inBar = useAdminBar();
  const subscriptions = useSubscriptionsAdmin();
  const [plans, setPlans] = useState(null);
  // Cancellations (with ids) and agreements: a partial plan shifts past a cancelled class it has
  // none for (S6 D1). Empty until read: the plans then show unshifted.
  const [shift, setShift] = useState({ cancellations: [], agreements: [] });
  const coursesAdmin = useCoursesAdmin();
  // Undefined while read (or when it failed): no state and no button until it is known.
  const [replacement, setReplacement] = useState(undefined);
  const [replacing, setReplacing] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const [result, moved] = await Promise.all([
      service.roster({ courseId, date, startsAt }),
      service.postponementOf({ courseId, date, startsAt }),
    ]);
    if (!result.ok || !moved.ok) {
      if (mounted.current) setState({ phase: 'failed' });
      return;
    }
    // Who has a mark and no agreement yet: "Por registrar acuerdo". Unknown (empty) if unread.
    const marked = result.data.filter((r) => r.postponementMiss).map((r) => r.planId);
    const read = moved.data && marked.length ? await service.forPlans(marked) : null;
    const agreed = new Set((read?.ok ? read.data.agreements : [])
      .filter((a) => a.postponementId === moved.data.id).map((a) => a.planId));
    if (mounted.current) {
      setState({
        phase: 'ready', rows: result.data, postponement: moved.data, agreed,
      });
    }
  }, [service, courseId, date, startsAt]);

  // shortcut: reads every replacement to find this class's; a filtered read when there are many.
  const loadReplacement = useCallback(async () => {
    const result = await coursesAdmin.listReplacements();
    if (!mounted.current || !result.ok) return;
    setReplacement(result.data.find((r) => r.courseId === courseId
      && r.date === date && r.startsAt === startsAt) ?? null);
  }, [coursesAdmin, courseId, date, startsAt]);

  useEffect(() => {
    mounted.current = true;
    if (service) load();
    if (coursesAdmin) loadReplacement();
    if (coursesAdmin?.listAgreements) {
      Promise.all([coursesAdmin.listCancellations(), coursesAdmin.listAgreements()])
        .then(([c, a]) => {
          if (!mounted.current || !c.ok || !a.ok) return;
          setShift({ cancellations: c.data, agreements: a.data });
        });
    }
    if (subscriptions) {
      subscriptions.listDetails({})
        .then((result) => {
          if (mounted.current) setPlans(result.ok ? result.data.flatMap((s) => s.plans ?? []) : 'failed');
        });
    }
    return () => { mounted.current = false; };
  }, [service, load, subscriptions, coursesAdmin, loadReplacement]);

  if (!service) return null;

  const retry = () => { setState({ phase: 'loading' }); load(); };
  if (state.phase === 'failed' || catalog.status === 'error') {
    return <PageState kind="error" message={CLASS_ERROR} onRetry={retry} />;
  }
  if (state.phase === 'loading' || catalog.status === 'loading') {
    return <PageState kind="loading" message={LOADING_CLASS} />;
  }
  const course = catalog.courses.find((c) => c.id === courseId);
  const { postponement } = state;
  // A moved class is where and when its postponement says; the weekday slot is only its original.
  const shown = postponement
    ? { date: postponement.newDate, startsAt: postponement.newStartsAt }
    : { date, startsAt };
  const endsAt = postponement ? postponement.newEndsAt : endOf(course, date, startsAt);
  const back = (
    <Link className="class-roster__back" to={origin.to}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      {origin.label}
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

  const ended = classEnded({ date: shown.date, endsAt, now: new Date() });
  const enrolled = state.rows.filter((r) => r.kind === 'enrolled');
  const makeups = state.rows.filter((r) => r.kind === 'makeup');
  const marked = enrolled.filter((r) => r.absent).length;
  const missed = enrolled.filter((r) => r.postponementMiss).length;
  const assumed = postponement ? ASSUMED_ATTENDED_POSTPONED : ASSUMED_ATTENDED;
  const help = ended ? assumed : MARK_AT_END;
  // Null while the plans are read, so the section waits instead of saying nobody is finishing.
  const ending = Array.isArray(plans) ? endingPlans({
    rows: enrolled,
    plans,
    course,
    holidays: catalog.holidays,
    date,
    startsAt,
    cancellations: shift.cancellations.filter((c) => c.courseId === courseId),
    agreements: shift.agreements,
  }) : null;
  const teacher = catalog.teachers.find((t) => t.id === course.teacherId)?.name;

  const toggleMiss = async (row) => {
    if (!ended) return;
    setMessage('');
    const act = row.postponementMiss ? service.clearPostponementMiss : service.markPostponementMiss;
    const result = await act({ planId: row.planId, date, startsAt });
    if (result.ok) await load();
    else setMessage(postponementMessage(result.code));
  };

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
      {inBar ? <AdminBar title={course.name} titleId="class-roster-title" back={origin} /> : back}
      <div className="class-roster__head">
        {!inBar && <h2 className="heading-sm" id="class-roster-title">{course.name}</h2>}
        <p className="class-roster__when">{dateLine(shown.date, `${shown.startsAt} a ${endsAt}`)}</p>
        {(teacher || replacement !== undefined) && (
          <p className="class-roster__teacher">
            {teacher}
            {replacement && (
              <>
                <span className="att-chip att-chip--violet">{REPLACED_CLASS}</span>
                <span className="class-roster__replaced">{givenBy(catalog.teachers.find((t) => t.id === replacement.teacherId)?.name ?? replacement.teacherId)}</span>
                <Link className="class-roster__replaced" to={agreementsLink(courseId, date, startsAt)}>{AGREEMENTS}</Link>
              </>
            )}
            {replacement !== undefined && (
              <Button size="sm" aria-label={REPLACE_TITLE} onClick={() => setReplacing(true)}>{REPLACE_CLASS}</Button>
            )}
          </p>
        )}
        <p className="class-roster__chips">
          <span className={`att-chip${ended ? '' : ' att-chip--violet'}`}>
            {ended ? HAPPENED : NOT_YET_HAPPENED}
          </span>
          {postponement && <span className="att-chip">{postponedFrom(shortDay(date))}</span>}
          {postponement && missed > 0 && (
            <span className="att-chip att-chip--amber">{postponementMisses(missed)}</span>
          )}
          {(!postponement || !ended) && (
            <span className="att-muted">{ended ? absencesMarked(marked) : UNMARKED}</span>
          )}
        </p>
      </div>
      {postponement && (
        <p className="class-roster__note" role="note">
          {postponedNote(classDay(date))}
          {' '}
          <Link to={agreementsLink(courseId, date, startsAt)}>{REGISTER_AGREEMENTS}</Link>
        </p>
      )}
      {!ended && (
        <p className="class-roster__note" role="status">
          {notYetNote(classDay(shown.date), endsAt)}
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
              <p className="class-roster__help">{help}</p>
              <ul className="class-roster__list">
                {enrolled.map((row) => (
                  <Row key={row.planId} name={row.name}>
                    <Who row={row}>
                      <span className="class-roster__plan">{planLine(row)}</span>
                      {row.postponementMiss && !state.agreed.has(row.planId) && (
                        <span className="class-roster__plan">{PENDING_AGREEMENT}</span>
                      )}
                    </Who>
                    {!ended && <span className="att-chip">{STATE_ENROLLED}</span>}
                    {ended && row.absent && <span className="att-chip att-chip--amber">{STATE_ABSENT}</span>}
                    {ended && row.postponementMiss && <span className="att-chip att-chip--amber">{STATE_POSTPONEMENT_MISS}</span>}
                    {ended && !row.absent && !row.postponementMiss && <span className="att-chip att-chip--violet">{STATE_ATTENDED}</span>}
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
                    {postponement && (
                      <button
                        type="button"
                        className="class-roster__mark"
                        aria-pressed={row.postponementMiss}
                        aria-disabled={!ended}
                        aria-label={postponementLabel(row.name)}
                        onClick={() => toggleMiss(row)}
                      >
                        {POSTPONEMENT_BUTTON}
                      </button>
                    )}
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
                  <Who row={row}>
                    <span className="class-roster__plan">{row.missed ? makeupOn(shortDate(row.missed.date)) : ''}</span>
                  </Who>
                  <span className="att-chip att-chip--violet">{ended ? STATE_ATTENDED : MAKING_UP}</span>
                </Row>
              ))}
            </ul>
            )}
          </section>
        </div>
        <div className="class-roster__column">
          {plans !== null && <EndingSection ending={ending} />}
        </div>
      </div>
      {coursesAdmin && (
        <ClassReplacementPanel
          target={replacing ? { date, startsAt } : null}
          course={course}
          teachers={catalog.teachers}
          replacement={replacement ?? null}
          coursesAdmin={coursesAdmin}
          onClose={() => setReplacing(false)}
          onChanged={loadReplacement}
        />
      )}
    </section>
  );
}

ClassRoster.propTypes = {
  courseId: PropTypes.string.isRequired,
  date: PropTypes.string.isRequired,
  startsAt: PropTypes.string.isRequired,
};
