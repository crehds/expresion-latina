/**
 * The next eight weeks of classes of a course, on its page (odd/tasks/
 * business-model-d2-rentals S7, A6): each date and time, the cancelled ones
 * marked "Anulada" with their reason. "Anular" asks for an optional reason and
 * cancels that one date; "Restaurar" brings it back while no rental holds the
 * time. After either, the page reads its data again (`onChanged`): the public
 * schedule and the attendance list take cancelled dates from the catalog.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useState,
} from 'react';

import {
  Button, Card, DataTable, Field, RowActions, SlideOver, SlideOverActions,
} from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { upcomingClassDates } from './CoursesAdminData';
import {
  CANCEL, CANCEL_CLASS, CANCEL_CLASS_FORM, CANCELLED_CLASS, CLASSES_LOAD_ERROR, CLASSES_TITLE,
  COLUMN_DATE, COLUMN_STATE, COLUMN_TIME, ERRORS, FIELD_REASON, NO_CLASSES, RESTORE_CLASS,
  RESTORE_OVERLAP, classLabel, errorMessage,
} from './coursesAdminCopy';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';

import './css/course-detail.css';

const MAX_REASON = 500;
const keyOf = (date, startsAt) => `${date}|${startsAt}`;

function CancelForm({ target, onSubmit, onCancel }) {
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
      <p className="text-md">{classLabel(target.date, target.startsAt)}</p>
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
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{CANCEL_CLASS_FORM}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

CancelForm.propTypes = {
  target: PropTypes.shape({ date: PropTypes.string, startsAt: PropTypes.string }).isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default function CourseClassDates({
  course, today, coursesAdmin, onChanged,
}) {
  const [cancellations, setCancellations] = useState(null);
  const [failed, setFailed] = useState(false);
  const [target, setTarget] = useState(null);
  const [code, setCode] = useState(null);

  const reload = useCallback(async () => {
    const result = await coursesAdmin.listCancellations();
    setFailed(!result.ok);
    if (result.ok) setCancellations(result.data.filter((c) => c.courseId === course.id));
  }, [coursesAdmin, course.id]);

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

  const restore = async (cancellation) => {
    const result = await coursesAdmin.restoreClassDate(cancellation.id);
    if (result.ok) setCode(null);
    else setCode(result.code);
    await refresh();
  };

  const byClass = new Map((cancellations ?? []).map((c) => [keyOf(c.date, c.startsAt), c]));
  const rows = cancellations
    ? upcomingClassDates(course, today)
      .map((row) => ({ ...row, cancellation: byClass.get(keyOf(row.date, row.startsAt)) }))
    : [];

  const columns = [
    { key: 'date', header: COLUMN_DATE, render: (row) => formatDateOnlyOrNull(row.date) },
    { key: 'time', header: COLUMN_TIME, render: (row) => row.startsAt },
    {
      key: 'state',
      header: COLUMN_STATE,
      render: (row) => (row.cancellation
        ? [CANCELLED_CLASS, row.cancellation.reason].filter(Boolean).join(' · ')
        : ''),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <RowActions>
          {row.cancellation ? (
            <Button size="sm" aria-label={`${RESTORE_CLASS} ${classLabel(row.date, row.startsAt)}`} onClick={() => restore(row.cancellation)}>
              {RESTORE_CLASS}
            </Button>
          ) : (
            <Button size="sm" variant="danger" aria-label={`${CANCEL_CLASS} ${classLabel(row.date, row.startsAt)}`} onClick={() => setTarget(row)}>
              {CANCEL_CLASS}
            </Button>
          )}
        </RowActions>
      ),
    },
  ];

  return (
    <div className="course-classes">
      <Card title={CLASSES_TITLE}>
        {failed && <p className="courses-admin__alert text-md" role="alert">{CLASSES_LOAD_ERROR}</p>}
        {code && (
          <p className="courses-admin__alert text-md" role="alert">
            {code === RESULT_CODES.OVERLAP ? RESTORE_OVERLAP : errorMessage(code)}
          </p>
        )}
        {cancellations && (
          <DataTable
            caption={CLASSES_TITLE}
            rows={rows}
            rowKey={(row) => keyOf(row.date, row.startsAt)}
            emptyMessage={NO_CLASSES}
            columns={columns}
          />
        )}
      </Card>
      <SlideOver open={Boolean(target)} title={CANCEL_CLASS_FORM} onClose={() => setTarget(null)}>
        {target && (
          <CancelForm
            key={keyOf(target.date, target.startsAt)}
            target={target}
            onSubmit={cancel}
            onCancel={() => setTarget(null)}
          />
        )}
      </SlideOver>
    </div>
  );
}

CourseClassDates.propTypes = {
  /** The course with its `cycles`, each with its `slots` (`namedCourses`). */
  course: PropTypes.shape({
    id: PropTypes.string, cycles: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  /** Today's Lima date (ISO). */
  today: PropTypes.string.isRequired,
  coursesAdmin: PropTypes.shape({
    listCancellations: PropTypes.func,
    cancelClassDate: PropTypes.func,
    restoreClassDate: PropTypes.func,
  }).isRequired,
  onChanged: PropTypes.func.isRequired,
};
