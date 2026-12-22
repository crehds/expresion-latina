/**
 * Who gives one class instead of the titular (odd/tasks/teacher-replacements S3): the side panel
 * of a course's "Próximas clases" and of a class's attendance page. The replacement is chosen from
 * the teachers, with the reason only the administration reads; the panel says what the
 * public schedule will show. A class that already has one can change it or drop it.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, Field, SlideOver, SlideOverActions,
} from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { checkReason, toReasonInput } from '../domain/classReasons';
import ClassReasonField from './ClassReasonField';
import {
  CANCEL, CHOOSE, FIELD_REPLACEMENT, REMOVE_REPLACEMENT, REPLACEMENT_IN_USE, REPLACEMENT_REQUIRED,
  REPLACE_TITLE, SAVE_REPLACEMENT, classLabel, errorMessage, scheduleLine, titularLine,
} from './coursesAdminCopy';

// Attendance opens this panel without the course pages, which load these.
import './css/courses-admin.css';
import './css/course-detail.css';

const TEACHERS = PropTypes.arrayOf(PropTypes.shape({
  id: PropTypes.string, name: PropTypes.string,
}));

function ReplacementForm({
  target, titular = null, teachers, replacement = null, coursesAdmin, onSave, onRemove, onCancel,
}) {
  const [teacherId, setTeacherId] = useState(replacement?.teacherId ?? '');
  const [reason, setReason] = useState(() => toReasonInput(replacement?.reason));
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const chosen = teachers.find((t) => t.id === teacherId)?.name;

  const act = async (action) => {
    if (saving) return;
    setMessage(null);
    setSaving(true);
    try {
      const result = await action();
      // Only a removal answers IN_USE: the replacement has agreements.
      if (result.code === RESULT_CODES.IN_USE) setMessage(REPLACEMENT_IN_USE);
      else if (!result.ok) setMessage(errorMessage(result.code || RESULT_CODES.UNKNOWN));
    } catch {
      setMessage(errorMessage(RESULT_CODES.UNKNOWN));
    } finally {
      setSaving(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (!ready) return;
    const checked = checkReason(reason);
    const found = {
      ...(teacherId ? {} : { teacher: REPLACEMENT_REQUIRED }),
      ...checked.errors,
    };
    setErrors(found);
    if (Object.keys(found).length) return;
    act(() => onSave({ teacherId, ...checked.value }));
  };

  return (
    <form className="courses-admin__form" noValidate aria-label={REPLACE_TITLE} onSubmit={submit}>
      <p className="text-md">{classLabel(target.date, target.startsAt)}</p>
      {titular && <p className="text-md class-replacement__muted">{titularLine(titular)}</p>}
      {message && <p className="courses-admin__alert text-md" role="alert">{message}</p>}
      <Field label={FIELD_REPLACEMENT} error={errors.teacher} required>
        {({ id, describedBy }) => (
          <select className="field__control" id={id} aria-describedby={describedBy} value={teacherId} onChange={(event) => setTeacherId(event.target.value)}>
            <option value="">{CHOOSE}</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </Field>
      <ClassReasonField
        coursesAdmin={coursesAdmin}
        value={reason}
        errors={errors}
        onChange={setReason}
        onReady={setReady}
      />
      {chosen && <p className="class-replacement__preview text-md">{scheduleLine(titular, chosen)}</p>}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving || !ready}>{SAVE_REPLACEMENT}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
        {replacement && (
          <Button variant="danger" disabled={saving} onClick={() => act(onRemove)}>{REMOVE_REPLACEMENT}</Button>
        )}
      </SlideOverActions>
    </form>
  );
}

const REPLACEMENT = PropTypes.shape({
  id: PropTypes.string, teacherId: PropTypes.string, reason: PropTypes.shape({}),
});

ReplacementForm.propTypes = {
  target: PropTypes.shape({ date: PropTypes.string, startsAt: PropTypes.string }).isRequired,
  titular: PropTypes.string,
  teachers: TEACHERS.isRequired,
  replacement: REPLACEMENT,
  coursesAdmin: PropTypes.shape({ listChangeReasons: PropTypes.func }).isRequired,
  onSave: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default function ClassReplacementPanel({
  target = null, course, teachers, replacement = null, coursesAdmin, onClose, onChanged,
}) {
  const titular = teachers.find((t) => t.id === course.teacherId)?.name ?? null;
  // The titular does not replace themself, unless the course changed titular after the record.
  const choices = teachers.filter(
    (t) => t.id !== course.teacherId || t.id === replacement?.teacherId,
  );

  const done = async () => {
    onClose();
    await onChanged();
    return { ok: true };
  };

  const save = async (choice) => {
    const result = await coursesAdmin.saveReplacement({
      courseId: course.id, date: target.date, startsAt: target.startsAt, ...choice,
    });
    return result.ok ? done() : result;
  };

  // Already gone (another tab removed it): the class has no replacement, which is what was asked.
  const remove = async () => {
    const result = await coursesAdmin.removeReplacement(replacement.id);
    return result.ok || result.code === RESULT_CODES.NOT_FOUND ? done() : result;
  };

  return (
    <SlideOver open={Boolean(target)} title={REPLACE_TITLE} onClose={onClose}>
      {target && (
        <ReplacementForm
          key={`${target.date}|${target.startsAt}`}
          target={target}
          titular={titular}
          teachers={choices}
          replacement={replacement}
          coursesAdmin={coursesAdmin}
          onSave={save}
          onRemove={remove}
          onCancel={onClose}
        />
      )}
    </SlideOver>
  );
}

ClassReplacementPanel.propTypes = {
  /** The class: its ISO date and start time; null keeps the panel closed. */
  target: PropTypes.shape({ date: PropTypes.string, startsAt: PropTypes.string }),
  course: PropTypes.shape({ id: PropTypes.string, teacherId: PropTypes.string }).isRequired,
  teachers: TEACHERS.isRequired,
  /** The class's current replacement, if any. */
  replacement: REPLACEMENT,
  coursesAdmin: PropTypes.shape({
    listChangeReasons: PropTypes.func,
    saveReplacement: PropTypes.func,
    removeReplacement: PropTypes.func,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  /** Reads the data again after a save or a removal. */
  onChanged: PropTypes.func.isRequired,
};
