/**
 * The next eight weeks of classes of a course, on its page (odd/tasks/
 * business-model-d2-rentals S7, A6): each date and time, the cancelled ones
 * marked "Anulada" with their reason. "Anular" asks for the reason and
 * cancels that one date; "Restaurar" brings it back while no rental holds the
 * time. After either, the page reads its data again (`onChanged`): the public
 * schedule and the attendance list take cancelled dates from the catalog.
 * "Reemplazo" records another teacher for one date (odd/tasks/teacher-replacements S3): the
 * state says who gives it, and cancelling the date drops its replacement.
 * "Postergar" moves a class to another date and hours (odd/tasks/class-postponements T3): the
 * original row is struck through with its reason and "Deshacer"; the moved class is listed at its
 * new date, where it can be replaced, postponed again, cancelled and, once marked, agreed. A
 * moved class keeps its original date and start as its key (D2). `?acuerdos=<date>T<start>` opens
 * the agreements of that cancelled, postponed or replaced class. A past class stays listed while it
 * has agreements to record. "Acuerdos" under a replacement is for who does not accept it
 * (odd/tasks/single-class-rental-changes S5).
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { useSearchParams } from 'react-router-dom';

import {
  Button, Card, DataTable, RowActions, SlideOver,
} from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { addDays } from '../../../shared/limaCalendar';
import useSubscriptionsAdmin from '../../subscriptions/composition/useSubscriptionsAdmin';
import { affectedPlans, enrolledPlans } from '../domain/cancellationAgreements';
import { missRows } from '../domain/classPostponements';
import { cycleSessions } from '../domain/cycles';
import { upcomingClassDates } from './CoursesAdminData';
import CancelClassForm from './CancelClassForm';
import CancellationAgreementsPanel from './CancellationAgreementsPanel';
import ClassPostponementPanel from './ClassPostponementPanel';
import ClassReplacementPanel from './ClassReplacementPanel';
import {
  AFFECTS_NOTE, AFFECTS_PENDING, AFFECTS_SHIFTED, AFFECTS_TITLE, AGREEMENTS, AGREEMENTS_LOAD_ERROR,
  CANCEL_CLASS, CANCEL_CLASS_FORM, CANCELLED_CLASS, CLASSES_LOAD_ERROR, CLASSES_TITLE, COLUMN_DATE,
  COLUMN_STATE, COLUMN_TIME, MISS_PLAN_SUFFIX, NO_CLASSES, POSTPONED_CLASS,
  POSTPONEMENTS_LOAD_ERROR, POSTPONE_CLASS, POSTPONE_MARKED, REPLACED_CLASS,
  REPLACEMENTS_LOAD_ERROR, REPLACEMENT_IN_USE, REPLACE_CLASS, RESTORE_CLASS, RESTORE_IN_USE,
  RESTORE_OVERLAP, SEE_AGREEMENTS, UNDO_OVERLAP, UNDO_POSTPONEMENT, bannerText, classLabel,
  dayMonth, dropsReplacement, errorMessage, givenBy, longClassLabel, makeupLine, noRoomLine,
  passesTo, pendingCountLabel, planLine, postponedFrom, reasonLine, shiftedLine,
} from './coursesAdminCopy';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';

import './css/course-detail.css';

const WEEKS = 8;
const keyOf = (date, startsAt) => `${date}|${startsAt}`;
const RESTORE_MESSAGES = {
  [RESULT_CODES.OVERLAP]: RESTORE_OVERLAP,
  [RESULT_CODES.IN_USE]: RESTORE_IN_USE,
};

/** Who a cancel would affect, before it is confirmed (S5). Nothing is said when nobody is. */
function AffectsPreview({ preview }) {
  const shifted = preview.filter((p) => p.state === 'shifted');
  const pending = preview.filter((p) => p.state === 'pending');
  if (!preview.length) return null;
  const group = (title, rows) => rows.length > 0 && (
    <div className="cancel-affects__group">
      <p className="text-md">{title}</p>
      <ul className="cancel-affects__list">
        {rows.map((r) => (
          <li key={r.planId}>
            <span>{r.personName}</span>
            <span className="class-replacement__muted">{r.line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <section className="cancel-affects" aria-labelledby="cancel-affects">
      <h3 className="text-md" id="cancel-affects">{AFFECTS_TITLE}</h3>
      {group(AFFECTS_SHIFTED, shifted)}
      {group(AFFECTS_PENDING, pending)}
      {pending.length > 0 && <p className="class-replacement__muted" role="note">{AFFECTS_NOTE}</p>}
    </section>
  );
}

AffectsPreview.propTypes = {
  preview: PropTypes.arrayOf(PropTypes.shape({
    planId: PropTypes.string,
    personName: PropTypes.string,
    state: PropTypes.string,
    line: PropTypes.string,
  })).isRequired,
};

export default function CourseClassDates({
  course, courses = [], holidays = [], rooms = [], teachers, today, coursesAdmin, onChanged,
}) {
  const subscriptionsAdmin = useSubscriptionsAdmin();
  const [agreements, setAgreements] = useState([]);
  const [students, setStudents] = useState([]);
  const [agreementsFailed, setAgreementsFailed] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [cancellations, setCancellations] = useState(null);
  const [replacements, setReplacements] = useState([]);
  const [failed, setFailed] = useState(false);
  const [replacementsFailed, setReplacementsFailed] = useState(false);
  const [target, setTarget] = useState(null);
  const [replacing, setReplacing] = useState(null);
  const [code, setCode] = useState(null);
  const [postponements, setPostponements] = useState([]);
  const [misses, setMisses] = useState(new Map());
  const [postponementsFailed, setPostponementsFailed] = useState(false);
  const [postponing, setPostponing] = useState(null);
  const [undoMessage, setUndoMessage] = useState(null);
  const [params] = useSearchParams();
  const linked = useRef(false);

  const reload = useCallback(async () => {
    const [result, replaced, moved] = await Promise.all([
      coursesAdmin.listCancellations(), coursesAdmin.listReplacements(),
      coursesAdmin.listPostponements(),
    ]);
    setPostponementsFailed(!moved.ok);
    if (moved.ok) {
      const mine = moved.data.filter((m) => m.courseId === course.id);
      const marked = await Promise.all(mine.map((m) => coursesAdmin.listPostponementMisses(m.id)));
      setMisses(new Map(mine.map((m, i) => [m.id, marked[i].ok ? marked[i].data : []])));
      setPostponements(mine);
    }
    setFailed(!result.ok);
    if (result.ok) setCancellations(result.data.filter((c) => c.courseId === course.id));
    setReplacementsFailed(!replaced.ok);
    if (replaced.ok) setReplacements(replaced.data.filter((r) => r.courseId === course.id));
    const [given, list, details] = await Promise.all([
      coursesAdmin.listAgreements ? coursesAdmin.listAgreements() : { ok: true, data: [] },
      subscriptionsAdmin ? subscriptionsAdmin.list({ status: 'confirmed' }) : { ok: true, data: [] },
      subscriptionsAdmin ? subscriptionsAdmin.listDetails({}) : { ok: true, data: [] },
    ]);
    setAgreementsFailed(!given.ok || !list.ok || !details.ok);
    if (given.ok) setAgreements(given.data);
    if (list.ok && details.ok) {
      const names = new Map(list.data.map((s) => [s.id, s.personFullName]));
      setStudents(details.data
        .filter((s) => s.status === 'confirmed' && names.has(s.id))
        .map((s) => ({ id: s.id, personName: names.get(s.id), plans: s.plans })));
    }
  }, [coursesAdmin, subscriptionsAdmin, course.id]);

  useEffect(() => { reload(); }, [reload]);

  // `?acuerdos=<date>T<start>` opens the agreements of that class, once.
  const link = params.get('acuerdos');
  useEffect(() => {
    if (!link || linked.current) return;
    const [date, startsAt] = link.split('T');
    const found = [...(cancellations ?? []), ...postponements, ...replacements]
      .find((c) => c.date === date && c.startsAt === startsAt);
    if (found) {
      linked.current = true;
      setViewing(found.id);
    }
  }, [link, cancellations, postponements, replacements]);

  // A cancel or a restore changes what the catalog says, so both are read again.
  const refresh = async () => {
    await reload();
    await onChanged();
  };

  const cancel = async (why) => {
    const result = await coursesAdmin.cancelClassDate({
      courseId: course.id, date: target.date, startsAt: target.startsAt, ...why,
    });
    // Cancelling drops the replacement and the move of the class: agreements and marks keep them.
    const agreed = target.replacement
      && agreements.some((a) => a.replacementId === target.replacement.id);
    if (result.code === RESULT_CODES.IN_USE && agreed) {
      return { ...result, message: REPLACEMENT_IN_USE };
    }
    if (result.code === RESULT_CODES.IN_USE && target.moved) {
      return { ...result, message: POSTPONE_MARKED };
    }
    // A second cancellation of the same class: it is already cancelled, just show it.
    if (result.ok || result.code === RESULT_CODES.DUPLICATE) {
      setTarget(null);
      await refresh();
      return { ok: true };
    }
    return result;
  };

  const whoIsAffected = (cancellation, given = agreements) => affectedPlans({
    cancellation,
    cycles: course.cycles,
    holidays,
    cancellations: cancellations ?? [],
    agreements: given,
    subscriptions: students,
    courseEndsOn: course.endsOn ?? null,
  });
  const planOf = (planId) => students.flatMap((s) => s.plans).find((p) => p.id === planId);
  const lastClassOf = (plan) => {
    const cycle = course.cycles.find((c) => c.id === plan.cycleId);
    return cycleSessions({
      cycle, slots: cycle.slots, holidays, courseEndsOn: course.endsOn ?? null,
    }).at(-1)?.date;
  };
  const previewOf = (row) => {
    const preview = whoIsAffected({ courseId: course.id, date: row.date, startsAt: row.startsAt });
    return preview.map((p) => {
      const plan = planOf(p.planId);
      const line = p.state === 'shifted'
        ? shiftedLine(plan, p.lastDate)
        : noRoomLine(plan, lastClassOf(plan));
      return { ...p, line };
    });
  };
  // The panel's rows: who, their plan, where they stand and what was agreed or the new end.
  const agreementRows = (cancellation) => whoIsAffected(cancellation).map((p) => {
    const plan = planOf(p.planId);
    // An agreed partial plan that could not shift anyway says so, as the mockup does.
    const couldNotShift = p.state === 'agreed' && plan.classCount
      && whoIsAffected(cancellation, agreements.filter((a) => a.id !== p.agreement.id))
        .some((q) => q.planId === p.planId && q.state === 'pending');
    return {
      ...p,
      planText: couldNotShift ? `${planLine(plan)}: no podía correrse` : planLine(plan),
      detail: p.state === 'shifted' ? `Ahora termina el ${dayMonth(p.lastDate)}.` : null,
    };
  });

  // Everyone enrolled in a replaced class; a make-up names the class it goes to.
  const makeupOf = (agreement) => {
    const plan = students.find((s) => s.id === agreement.compensationId)?.plans[0];
    const of = courses.find((c) => c.id === plan?.courseId);
    const cycle = of?.cycles.find((c) => c.id === plan.cycleId);
    const found = cycle && cycleSessions({
      cycle, slots: cycle.slots, holidays, courseEndsOn: of.endsOn ?? null,
    }).find((c) => c.date === plan.firstClass);
    return found ? makeupLine({ ...found, courseName: of.name }) : null;
  };
  const replacementRows = (replacement) => enrolledPlans({
    replacement,
    cycles: course.cycles,
    holidays,
    cancellations: cancellations ?? [],
    agreements,
    subscriptions: students,
    courseEndsOn: course.endsOn ?? null,
  }).map((r) => ({
    ...r,
    planText: planLine(planOf(r.planId)),
    detail: r.agreement?.kind === 'makeup' ? makeupOf(r.agreement) : null,
  }));

  const restore = async (cancellation) => {
    const result = await coursesAdmin.restoreClassDate(cancellation.id);
    if (result.ok) setCode(null);
    else setCode(result.code);
    await refresh();
  };

  const byClass = new Map((cancellations ?? []).map((c) => [keyOf(c.date, c.startsAt), c]));
  const replacedBy = new Map(replacements.map((r) => [keyOf(r.date, r.startsAt), r]));
  const movedFrom = new Map(postponements.map((m) => [keyOf(m.date, m.startsAt), m]));
  const teacherName = (id) => teachers.find((t) => t.id === id)?.name ?? id;

  const missesOf = (m) => missRows({
    postponementId: m.id, planIds: misses.get(m.id) ?? [], agreements, students,
  });
  const owedOf = (m) => missesOf(m).filter((r) => r.state === 'pending').length;
  // Marks come after the moved class ended, so a marked class has happened.
  const happened = (m) => m.newDate < today || (misses.get(m.id) ?? []).length > 0;
  const lastDate = addDays(today, WEEKS * 7 - 1);
  const shown = (m) => (m.newDate < today ? owedOf(m) > 0 : m.newDate <= lastDate);

  const pendingOf = (c) => whoIsAffected(c).filter((a) => a.state === 'pending').length;
  const rows = cancellations ? [
    ...cancellations.filter((c) => c.date < today && pendingOf(c) > 0)
      .map((c) => ({ ...c, cancellation: c })),
    ...upcomingClassDates(course, today).map((row) => ({
      ...row,
      courseId: course.id,
      cancellation: byClass.get(keyOf(row.date, row.startsAt)),
      replacement: replacedBy.get(keyOf(row.date, row.startsAt)),
      postponed: movedFrom.get(keyOf(row.date, row.startsAt)),
    })),
    ...postponements.filter(shown).map((m) => ({
      date: m.newDate,
      startsAt: m.newStartsAt,
      endsAt: m.newEndsAt,
      courseId: course.id,
      moved: m,
      replacement: replacedBy.get(keyOf(m.date, m.startsAt)),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt)) : [];
  // A class is cancelled, replaced and agreed under its original date and start (D2).
  const originalOf = (row) => (row.moved
    ? { ...row, date: row.moved.date, startsAt: row.moved.startsAt }
    : row);
  const rowKey = (row) => (row.moved ? `moved|${row.moved.id}` : keyOf(row.date, row.startsAt));

  const enrolledIn = (key) => students.flatMap((st) => st.plans).filter((plan) => {
    const cycle = course.cycles.find((c) => c.id === plan.cycleId);
    return plan.courseId === course.id && cycle && (!plan.firstClass || key.date >= plan.firstClass)
      && cycleSessions({
        cycle, slots: cycle.slots, holidays, courseEndsOn: course.endsOn ?? null,
      }).some((c) => c.date === key.date && c.startsAt === key.startsAt);
  }).length;

  const undo = async (move) => {
    const result = await coursesAdmin.undoPostponement(move.id);
    let text = null;
    if (!result.ok && result.code !== RESULT_CODES.NOT_FOUND) {
      if (result.code === RESULT_CODES.IN_USE) text = POSTPONE_MARKED;
      else text = result.code === RESULT_CODES.OVERLAP ? UNDO_OVERLAP : errorMessage(result.code);
    }
    setUndoMessage(text);
    await refresh();
  };

  // The agreements of a postponed class: who was marked, from the plans' own lines.
  const postponementAgreementRows = (m) => missesOf(m).map((r) => ({
    ...r, planText: `${planLine(planOf(r.planId))}${MISS_PLAN_SUFFIX}`,
  }));

  const owing = (cancellations ?? [])
    .map((c) => ({ ...c, pending: pendingOf(c) }))
    .filter((c) => c.pending > 0)
    .sort((a, b) => keyOf(a.date, a.startsAt).localeCompare(keyOf(b.date, b.startsAt)));
  const owed = owing.reduce((sum, c) => sum + c.pending, 0);
  const viewed = viewing && (cancellations ?? []).find((c) => c.id === viewing);
  const viewedMove = viewing && postponements.find((m) => m.id === viewing);
  const viewedReplacement = viewing && replacements.find((r) => r.id === viewing);

  const struck = (row, text) => (row.postponed ? <span className="course-classes__struck">{text}</span> : text);
  let agreeing = { cancellation: null, rows: [] };
  if (viewed) agreeing = { cancellation: viewed, rows: agreementRows(viewed) };
  else if (viewedMove) {
    agreeing = {
      cause: 'postponement', cancellation: viewedMove, rows: postponementAgreementRows(viewedMove),
    };
  } else if (viewedReplacement) {
    const move = movedFrom.get(keyOf(viewedReplacement.date, viewedReplacement.startsAt));
    agreeing = {
      cause: 'replacement',
      cancellation: {
        ...viewedReplacement,
        ...(move && { date: move.newDate, startsAt: move.newStartsAt }),
        teacherName: teacherName(viewedReplacement.teacherId),
      },
      rows: replacementRows(viewedReplacement),
    };
  }
  const replacementAgreements = (row) => (
    <button
      type="button"
      className="course-classes__link"
      aria-label={`${AGREEMENTS} ${classLabel(row.date, row.startsAt)}`}
      onClick={() => setViewing(row.replacement.id)}
    >
      {AGREEMENTS}
    </button>
  );

  const columns = [
    { key: 'date', header: COLUMN_DATE, render: (row) => struck(row, formatDateOnlyOrNull(row.date)) },
    { key: 'time', header: COLUMN_TIME, render: (row) => struck(row, row.startsAt) },
    {
      key: 'state',
      header: COLUMN_STATE,
      render: (row) => {
        if (row.cancellation) {
          const pending = pendingOf(row.cancellation);
          const text = [CANCELLED_CLASS, reasonLine(row.cancellation.reason)].filter(Boolean).join(' · ');
          if (!pending) return text;
          return (
            <span>
              <span>{text}</span>
              <span className="agreements__owed">{pendingCountLabel(pending)}</span>
            </span>
          );
        }
        if (row.postponed) {
          return (
            <span>
              <span className="class-replacement__state">
                <span className="class-replacement__chip">{POSTPONED_CLASS}</span>
                {row.postponed.reason && <span>{reasonLine(row.postponed.reason)}</span>}
              </span>
              <span className="class-replacement__muted course-classes__line">{passesTo(row.postponed)}</span>
            </span>
          );
        }
        if (row.moved) {
          const pending = owedOf(row.moved);
          return (
            <span>
              <span className="class-replacement__state">
                <span className="class-replacement__chip">{POSTPONED_CLASS}</span>
                <span className="class-replacement__muted">{postponedFrom(row.moved.date)}</span>
                {row.replacement && (
                  <>
                    <span className="class-replacement__chip">{REPLACED_CLASS}</span>
                    <span className="class-replacement__muted">{givenBy(teacherName(row.replacement.teacherId))}</span>
                  </>
                )}
              </span>
              {pending > 0 && <span className="agreements__owed">{pendingCountLabel(pending)}</span>}
              {row.replacement && replacementAgreements(row)}
            </span>
          );
        }
        if (!row.replacement) return '';
        return (
          <span>
            <span className="class-replacement__state">
              <span className="class-replacement__chip">{REPLACED_CLASS}</span>
              <span className="class-replacement__muted">{givenBy(teacherName(row.replacement.teacherId))}</span>
            </span>
            {replacementAgreements(row)}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      render: (row) => {
        const label = classLabel(row.date, row.startsAt);
        const original = originalOf(row);
        if (row.cancellation) {
          return (
            <RowActions>
              {whoIsAffected(row.cancellation).length > 0 && (
                <Button size="sm" aria-label={`${AGREEMENTS} ${label}`} onClick={() => setViewing(row.cancellation.id)}>
                  {AGREEMENTS}
                </Button>
              )}
              <Button size="sm" aria-label={`${RESTORE_CLASS} ${label}`} onClick={() => restore(row.cancellation)}>
                {RESTORE_CLASS}
              </Button>
            </RowActions>
          );
        }
        if (row.postponed) {
          return (
            <RowActions>
              {!happened(row.postponed) && (
                <Button size="sm" aria-label={`${UNDO_POSTPONEMENT} la postergación del ${label}`} onClick={() => undo(row.postponed)}>
                  {UNDO_POSTPONEMENT}
                </Button>
              )}
            </RowActions>
          );
        }
        if (row.moved && happened(row.moved)) {
          return (
            <RowActions>
              {(misses.get(row.moved.id) ?? []).length > 0 && (
                <Button size="sm" aria-label={`${AGREEMENTS} ${label}`} onClick={() => setViewing(row.moved.id)}>
                  {AGREEMENTS}
                </Button>
              )}
            </RowActions>
          );
        }
        return (
          <RowActions>
            <Button size="sm" aria-label={`${REPLACE_CLASS} ${label}`} onClick={() => setReplacing(original)}>
              {REPLACE_CLASS}
            </Button>
            <Button size="sm" aria-label={`${POSTPONE_CLASS} ${label}`} onClick={() => setPostponing(row)}>
              {POSTPONE_CLASS}
            </Button>
            <Button size="sm" variant="danger" aria-label={`${CANCEL_CLASS} ${label}`} onClick={() => setTarget(original)}>
              {CANCEL_CLASS}
            </Button>
          </RowActions>
        );
      },
    },
  ];

  return (
    <div className="course-classes">
      <Card title={CLASSES_TITLE}>
        {failed && <p className="courses-admin__alert text-md" role="alert">{CLASSES_LOAD_ERROR}</p>}
        {replacementsFailed && <p className="courses-admin__alert text-md" role="alert">{REPLACEMENTS_LOAD_ERROR}</p>}
        {code && (
          <p className="courses-admin__alert text-md" role="alert">
            {RESTORE_MESSAGES[code] ?? errorMessage(code)}
          </p>
        )}
        {postponementsFailed && <p className="courses-admin__alert text-md" role="alert">{POSTPONEMENTS_LOAD_ERROR}</p>}
        {undoMessage && <p className="courses-admin__alert text-md" role="alert">{undoMessage}</p>}
        {agreementsFailed && <p className="courses-admin__alert text-md" role="alert">{AGREEMENTS_LOAD_ERROR}</p>}
        {owing.length > 0 && (
          <div className="agreements-banner" role="status">
            <span>{bannerText(owed, owing.map((c) => c.date))}</span>
            <Button size="sm" onClick={() => setViewing(owing[0].id)}>{SEE_AGREEMENTS}</Button>
          </div>
        )}
        {cancellations && (
          <DataTable
            caption={CLASSES_TITLE}
            rows={rows}
            rowKey={rowKey}
            emptyMessage={NO_CLASSES}
            columns={columns}
            stacked
          />
        )}
      </Card>
      <SlideOver open={Boolean(target)} title={CANCEL_CLASS_FORM} onClose={() => setTarget(null)}>
        {target && (
          <CancelClassForm
            key={keyOf(target.date, target.startsAt)}
            intro={(
              <>
                <p className="text-md">{longClassLabel(target.date, target.startsAt)}</p>
                {target.replacement && (
                  <p className="text-md class-replacement__muted">
                    {dropsReplacement(teacherName(target.replacement.teacherId))}
                  </p>
                )}
              </>
            )}
            coursesAdmin={coursesAdmin}
            onSubmit={cancel}
            onCancel={() => setTarget(null)}
          >
            <AffectsPreview preview={previewOf(target)} />
          </CancelClassForm>
        )}
      </SlideOver>
      <CancellationAgreementsPanel
        cause={agreeing.cause}
        cancellation={agreeing.cancellation}
        rows={agreeing.rows}
        courses={courses}
        holidays={holidays}
        today={today}
        skipClasses={new Set([...(cancellations ?? []), ...postponements]
          .map((c) => `${course.id}|${c.date}|${c.startsAt}`))}
        coursesAdmin={coursesAdmin}
        onClose={() => setViewing(null)}
        onChanged={refresh}
      />
      <ClassPostponementPanel
        target={postponing ? { ...postponing, postponement: postponing.moved } : null}
        roomName={rooms.find((r) => r.id === course.roomId)?.name}
        enrolled={postponing ? enrolledIn(originalOf(postponing)) : 0}
        coursesAdmin={coursesAdmin}
        onClose={() => setPostponing(null)}
        onChanged={refresh}
      />
      <ClassReplacementPanel
        target={replacing}
        course={course}
        teachers={teachers}
        replacement={replacing?.replacement ?? null}
        coursesAdmin={coursesAdmin}
        onClose={() => setReplacing(null)}
        onChanged={refresh}
      />
    </div>
  );
}

CourseClassDates.propTypes = {
  /** The course with its `cycles`, each with its `slots` (`namedCourses`). */
  course: PropTypes.shape({
    id: PropTypes.string,
    teacherId: PropTypes.string,
    roomId: PropTypes.string,
    endsOn: PropTypes.string,
    cycles: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  /** Every course with its cycles and slots: a make-up or a free class can be of any of them. */
  courses: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })),
  /** Every room (`{ id, name }`), to say where a postponed class stays. */
  rooms: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, name: PropTypes.string })),
  /** The holidays (`{ day, name }`): they have no class. */
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })),
  /** Every teacher, for the replacement and to name it. */
  teachers: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string, name: PropTypes.string,
  })).isRequired,
  /** Today's Lima date (ISO). */
  today: PropTypes.string.isRequired,
  coursesAdmin: PropTypes.shape({
    listCancellations: PropTypes.func,
    listChangeReasons: PropTypes.func,
    cancelClassDate: PropTypes.func,
    restoreClassDate: PropTypes.func,
    listAgreements: PropTypes.func,
    recordAgreement: PropTypes.func,
    recordReplacementAgreement: PropTypes.func,
    removeAgreement: PropTypes.func,
    listReplacements: PropTypes.func,
    saveReplacement: PropTypes.func,
    removeReplacement: PropTypes.func,
    listPostponements: PropTypes.func,
    listPostponementMisses: PropTypes.func,
    undoPostponement: PropTypes.func,
  }).isRequired,
  onChanged: PropTypes.func.isRequired,
};
