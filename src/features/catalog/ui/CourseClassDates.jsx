/**
 * The next eight weeks of classes of a course, on its page (odd/tasks/
 * business-model-d2-rentals S7, A6): each date and time, the cancelled ones
 * marked "Anulada" with their reason. "Anular" asks for an optional reason and
 * cancels that one date; "Restaurar" brings it back while no rental holds the
 * time. After either, the page reads its data again (`onChanged`): the public
 * schedule and the attendance list take cancelled dates from the catalog.
 * "Reemplazo" records another teacher for one date (odd/tasks/teacher-replacements S3): the
 * state says who gives it, and cancelling the date drops its replacement.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useState,
} from 'react';

import {
  Button, Card, DataTable, Field, RowActions, SlideOver, SlideOverActions,
} from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import useSubscriptionsAdmin from '../../subscriptions/composition/useSubscriptionsAdmin';
import { affectedPlans } from '../domain/cancellationAgreements';
import { cycleSessions } from '../domain/cycles';
import { upcomingClassDates } from './CoursesAdminData';
import CancellationAgreementsPanel from './CancellationAgreementsPanel';
import ClassReplacementPanel from './ClassReplacementPanel';
import {
  AFFECTS_NOTE, AFFECTS_PENDING, AFFECTS_SHIFTED, AFFECTS_TITLE, AGREEMENTS, AGREEMENTS_LOAD_ERROR,
  CANCEL, CANCEL_CLASS, CANCEL_CLASS_FORM, CANCELLED_CLASS, CLASSES_LOAD_ERROR, CLASSES_TITLE,
  COLUMN_DATE, COLUMN_STATE, COLUMN_TIME, ERRORS, FIELD_REASON, NO_CLASSES, REPLACED_CLASS,
  REPLACEMENTS_LOAD_ERROR, REPLACE_CLASS, RESTORE_CLASS, RESTORE_IN_USE, RESTORE_OVERLAP,
  SEE_AGREEMENTS, bannerText, classLabel, dayMonth, dropsReplacement, errorMessage, givenBy,
  longClassLabel, noRoomLine, pendingCountLabel, planLine, shiftedLine,
} from './coursesAdminCopy';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';

import './css/course-detail.css';

const MAX_REASON = 500;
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

function CancelForm({
  target, replacedBy = null, preview = [], onSubmit, onCancel,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const text = reason.trim();
    setError(null);
    if (text.length > MAX_REASON) {
      setError(ERRORS.reason);
      return;
    }
    setSaving(true);
    try {
      const result = await onSubmit(text || null);
      if (!result.ok) setError(errorMessage(result.code || RESULT_CODES.UNKNOWN));
    } catch {
      setError(errorMessage(RESULT_CODES.UNKNOWN));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="courses-admin__form" noValidate aria-label={CANCEL_CLASS_FORM} onSubmit={submit}>
      <p className="text-md">{longClassLabel(target.date, target.startsAt)}</p>
      {replacedBy && <p className="text-md class-replacement__muted">{dropsReplacement(replacedBy)}</p>}
      {error && <p className="courses-admin__alert text-md" role="alert">{error}</p>}
      <Field label={FIELD_REASON}>
        {({ id }) => (
          <input
            id={id}
            className="field__control"
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </Field>
      <AffectsPreview preview={preview} />
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{CANCEL_CLASS_FORM}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

CancelForm.propTypes = {
  target: PropTypes.shape({ date: PropTypes.string, startsAt: PropTypes.string }).isRequired,
  /** Who replaces the titular that day: cancelling drops that record. */
  replacedBy: PropTypes.string,
  /** Who the cancel affects, as `affectedPlans` rows with their `line`. */
  preview: PropTypes.arrayOf(PropTypes.shape({})),
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default function CourseClassDates({
  course, courses = [], holidays = [], teachers, today, coursesAdmin, onChanged,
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

  const reload = useCallback(async () => {
    const [result, replaced] = await Promise.all([
      coursesAdmin.listCancellations(), coursesAdmin.listReplacements(),
    ]);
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
        .map((s) => ({ personName: names.get(s.id), plans: s.plans })));
    }
  }, [coursesAdmin, subscriptionsAdmin, course.id]);

  useEffect(() => { reload(); }, [reload]);

  // A cancel or a restore changes what the catalog says, so both are read again.
  const refresh = async () => {
    await reload();
    await onChanged();
  };

  const cancel = async (reason) => {
    const result = await coursesAdmin.cancelClassDate({
      courseId: course.id, date: target.date, startsAt: target.startsAt, reason,
    });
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

  const restore = async (cancellation) => {
    const result = await coursesAdmin.restoreClassDate(cancellation.id);
    if (result.ok) setCode(null);
    else setCode(result.code);
    await refresh();
  };

  const byClass = new Map((cancellations ?? []).map((c) => [keyOf(c.date, c.startsAt), c]));
  const replacedBy = new Map(replacements.map((r) => [keyOf(r.date, r.startsAt), r]));
  const teacherName = (id) => teachers.find((t) => t.id === id)?.name ?? id;
  const rows = cancellations
    ? upcomingClassDates(course, today).map((row) => ({
      ...row,
      cancellation: byClass.get(keyOf(row.date, row.startsAt)),
      replacement: replacedBy.get(keyOf(row.date, row.startsAt)),
    }))
    : [];

  const pendingOf = (c) => whoIsAffected(c).filter((a) => a.state === 'pending').length;
  const owing = (cancellations ?? [])
    .map((c) => ({ ...c, pending: pendingOf(c) }))
    .filter((c) => c.pending > 0)
    .sort((a, b) => keyOf(a.date, a.startsAt).localeCompare(keyOf(b.date, b.startsAt)));
  const owed = owing.reduce((sum, c) => sum + c.pending, 0);
  const viewed = viewing && (cancellations ?? []).find((c) => c.id === viewing);

  const columns = [
    { key: 'date', header: COLUMN_DATE, render: (row) => formatDateOnlyOrNull(row.date) },
    { key: 'time', header: COLUMN_TIME, render: (row) => row.startsAt },
    {
      key: 'state',
      header: COLUMN_STATE,
      render: (row) => {
        if (row.cancellation) {
          const pending = pendingOf(row.cancellation);
          const text = [CANCELLED_CLASS, row.cancellation.reason].filter(Boolean).join(' · ');
          if (!pending) return text;
          return (
            <span>
              <span>{text}</span>
              <span className="agreements__owed">{pendingCountLabel(pending)}</span>
            </span>
          );
        }
        if (!row.replacement) return '';
        return (
          <span className="class-replacement__state">
            <span className="class-replacement__chip">{REPLACED_CLASS}</span>
            <span className="class-replacement__muted">{givenBy(teacherName(row.replacement.teacherId))}</span>
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <RowActions>
          {row.cancellation ? (
            <>
              {whoIsAffected(row.cancellation).length > 0 && (
                <Button size="sm" aria-label={`${AGREEMENTS} ${classLabel(row.date, row.startsAt)}`} onClick={() => setViewing(row.cancellation.id)}>
                  {AGREEMENTS}
                </Button>
              )}
              <Button size="sm" aria-label={`${RESTORE_CLASS} ${classLabel(row.date, row.startsAt)}`} onClick={() => restore(row.cancellation)}>
                {RESTORE_CLASS}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" aria-label={`${REPLACE_CLASS} ${classLabel(row.date, row.startsAt)}`} onClick={() => setReplacing(row)}>
                {REPLACE_CLASS}
              </Button>
              <Button size="sm" variant="danger" aria-label={`${CANCEL_CLASS} ${classLabel(row.date, row.startsAt)}`} onClick={() => setTarget(row)}>
                {CANCEL_CLASS}
              </Button>
            </>
          )}
        </RowActions>
      ),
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
            rowKey={(row) => keyOf(row.date, row.startsAt)}
            emptyMessage={NO_CLASSES}
            columns={columns}
            stacked
          />
        )}
      </Card>
      <SlideOver open={Boolean(target)} title={CANCEL_CLASS_FORM} onClose={() => setTarget(null)}>
        {target && (
          <CancelForm
            key={keyOf(target.date, target.startsAt)}
            target={target}
            replacedBy={target.replacement ? teacherName(target.replacement.teacherId) : null}
            preview={previewOf(target)}
            onSubmit={cancel}
            onCancel={() => setTarget(null)}
          />
        )}
      </SlideOver>
      <CancellationAgreementsPanel
        cancellation={viewed || null}
        rows={viewed ? agreementRows(viewed) : []}
        courses={courses}
        holidays={holidays}
        today={today}
        skipClasses={new Set((cancellations ?? []).map((c) => `${course.id}|${c.date}|${c.startsAt}`))}
        coursesAdmin={coursesAdmin}
        onClose={() => setViewing(null)}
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
    endsOn: PropTypes.string,
    cycles: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  /** Every course with its cycles and slots: a make-up or a free class can be of any of them. */
  courses: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })),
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
    cancelClassDate: PropTypes.func,
    restoreClassDate: PropTypes.func,
    listAgreements: PropTypes.func,
    recordAgreement: PropTypes.func,
    removeAgreement: PropTypes.func,
    listReplacements: PropTypes.func,
    saveReplacement: PropTypes.func,
    removeReplacement: PropTypes.func,
  }).isRequired,
  onChanged: PropTypes.func.isRequired,
};
