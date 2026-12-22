/**
 * "Postergar clase": the new date and hours, the reason and its detail, the same form for a class
 * of a course and for a single class. Before saving, the room is asked what would clash
 * (`findClashes(slot)`, a result with the lines to show); the database still refuses a clash as
 * the backstop. `onSave(slot, { reasonId, detail })` resolves to a result; `refusals` are the
 * messages of its codes. `affects` says who it affects and `noteOf(newDate)` what comes next.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { clashLine } from '../../singleClasses/domain/admin/classModel';
import { checkReason, toReasonInput } from '../domain/classReasons';
import ClassReasonField from './ClassReasonField';
import {
  AFFECTS_TITLE, CANCEL, FIELD_NEW_DATE, POSTPONE_CLASH_HELP, POSTPONE_CLASS_FORM,
  POSTPONE_DATE_REQUIRED, POSTPONE_HOURS, SLOT_ENDS, SLOT_STARTS, errorMessage, stillInRoom,
} from './coursesAdminCopy';

import './css/course-detail.css';

export default function PostponeClassForm({
  initial, intro = null, roomName = undefined, affects, noteOf, coursesAdmin, findClashes,
  onSave, refusals, onCancel,
}) {
  const [newDate, setNewDate] = useState(initial.newDate ?? '');
  const [from, setFrom] = useState(initial.startsAt);
  const [to, setTo] = useState(initial.endsAt);
  const [reason, setReason] = useState(() => toReasonInput(initial.reason));
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState({});
  const [clashes, setClashes] = useState([]);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const checked = checkReason(reason);
    const found = {
      ...(newDate ? {} : { newDate: POSTPONE_DATE_REQUIRED }),
      ...(from && to && to > from ? {} : { hours: POSTPONE_HOURS }),
      ...checked.errors,
    };
    setErrors(found);
    setClashes([]);
    setMessage(null);
    if (Object.keys(found).length) return;
    const slot = { newDate, startsAt: from, endsAt: to };
    const asked = await findClashes(slot);
    if (!asked.ok) {
      setMessage(errorMessage(asked.code || RESULT_CODES.UNKNOWN));
      return;
    }
    if (asked.data.length) {
      setClashes(asked.data);
      return;
    }
    const result = await onSave(slot, checked.value);
    if (!result.ok) {
      setMessage(refusals[result.code] ?? errorMessage(result.code || RESULT_CODES.UNKNOWN));
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving || !ready) return;
    setSaving(true);
    try {
      await save();
    } catch {
      setMessage(errorMessage(RESULT_CODES.UNKNOWN));
    } finally {
      setSaving(false);
    }
  };

  const input = (label, type, value, onChange, error) => (
    <Field label={label} error={error}>
      {({ id, describedBy }) => (
        <input id={id} className="field__control" type={type} aria-describedby={describedBy} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );

  const note = noteOf(newDate);
  return (
    <form className="courses-admin__form" noValidate aria-label={POSTPONE_CLASS_FORM} onSubmit={submit}>
      {intro}
      {message && <p className="courses-admin__alert text-md" role="alert">{message}</p>}
      {input(FIELD_NEW_DATE, 'date', newDate, setNewDate, errors.newDate)}
      <div className="postpone-hours">
        {input(SLOT_STARTS, 'time', from, setFrom)}
        {input(SLOT_ENDS, 'time', to, setTo, errors.hours)}
      </div>
      {roomName && <p className="class-replacement__muted text-md">{stillInRoom(roomName)}</p>}
      {clashes.length > 0 && (
        <div className="postpone-clash" role="alert">
          {clashes.map((c) => <p key={`${c.kind}|${c.startsAt}|${c.label}`} className="text-md">{clashLine(c)}</p>)}
          <p className="class-replacement__muted text-md">{POSTPONE_CLASH_HELP}</p>
        </div>
      )}
      <ClassReasonField
        coursesAdmin={coursesAdmin}
        value={reason}
        errors={errors}
        onChange={setReason}
        onReady={setReady}
      />
      <section className="cancel-affects" aria-labelledby="postpone-affects">
        <h3 className="text-md" id="postpone-affects">{AFFECTS_TITLE}</h3>
        <p className="text-md">{affects}</p>
        {note && <p className="class-replacement__muted text-md" role="note">{note}</p>}
      </section>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving || !ready}>{POSTPONE_CLASS_FORM}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

PostponeClassForm.propTypes = {
  /** What the fields start from; `newDate` and `reason` only for a class already moved. */
  initial: PropTypes.shape({
    newDate: PropTypes.string,
    startsAt: PropTypes.string,
    endsAt: PropTypes.string,
    reason: PropTypes.shape({}),
  }).isRequired,
  intro: PropTypes.node,
  /** The room, named in "Sigue en el …". */
  roomName: PropTypes.string,
  affects: PropTypes.string.isRequired,
  noteOf: PropTypes.func.isRequired,
  coursesAdmin: PropTypes.shape({ listChangeReasons: PropTypes.func }).isRequired,
  findClashes: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  refusals: PropTypes.objectOf(PropTypes.string).isRequired,
  onCancel: PropTypes.func.isRequired,
};
