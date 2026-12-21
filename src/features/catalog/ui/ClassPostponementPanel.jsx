/**
 * "Postergar clase" (odd/tasks/class-postponements S5 S6 S8): moves one class of a course to
 * another date and hours in the same room, with its reason. A class already moved can be
 * moved again from here, without undoing it first. Before saving, the room is asked what would
 * clash; the database still refuses a clash (OVERLAP) as the backstop.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, Field, SlideOver, SlideOverActions,
} from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { clashLine } from '../../singleClasses/domain/admin/classModel';
import { outsideClashes } from '../domain/classPostponements';
import { checkReason, toReasonInput } from '../domain/classReasons';
import ClassReasonField from './ClassReasonField';
import {
  CANCEL, FIELD_NEW_DATE, POSTPONE_CLASH_HELP, POSTPONE_CLASS_FORM,
  POSTPONE_DATE_REQUIRED, POSTPONE_HOURS, POSTPONE_MARKED, POSTPONE_OVERLAP, SLOT_ENDS,
  SLOT_STARTS, AFFECTS_TITLE, enrolledLine, errorMessage, longClassLabel, postponeNote,
  stillInRoom,
} from './coursesAdminCopy';

const REFUSALS = {
  [RESULT_CODES.OVERLAP]: POSTPONE_OVERLAP,
  [RESULT_CODES.IN_USE]: POSTPONE_MARKED,
};

function PostponeForm({
  target, roomName = undefined, enrolled, coursesAdmin, onDone, onCancel,
}) {
  const moved = target.postponement ?? null;
  const [newDate, setNewDate] = useState(moved ? target.date : '');
  const [from, setFrom] = useState(target.startsAt);
  const [to, setTo] = useState(target.endsAt);
  const [reason, setReason] = useState(() => toReasonInput(moved?.reason));
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState({});
  const [clashes, setClashes] = useState([]);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  // The class's own key: where it was before any move.
  const key = moved ?? target;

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
    const asked = await coursesAdmin.postponementClashes({
      date: newDate, startsAt: from, endsAt: to, excludeId: moved?.id,
    });
    if (!asked.ok) {
      setMessage(errorMessage(asked.code || RESULT_CODES.UNKNOWN));
      return;
    }
    const taken = outsideClashes(asked.data, { date: key.date, startsAt: key.startsAt, newDate });
    if (taken.length) {
      setClashes(taken);
      return;
    }
    const slot = { newDate, newStartsAt: from, newEndsAt: to };
    const result = moved
      ? await coursesAdmin.repostponeClass(moved.id, { ...slot, ...checked.value })
      : await coursesAdmin.postponeClass({
        courseId: target.courseId,
        date: key.date,
        startsAt: key.startsAt,
        ...slot,
        ...checked.value,
      });
    if (result.ok) await onDone();
    else setMessage(REFUSALS[result.code] ?? errorMessage(result.code || RESULT_CODES.UNKNOWN));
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

  return (
    <form className="courses-admin__form" noValidate aria-label={POSTPONE_CLASS_FORM} onSubmit={submit}>
      <p className="text-md">{longClassLabel(target.date, target.startsAt)}</p>
      {message && <p className="courses-admin__alert text-md" role="alert">{message}</p>}
      {input(FIELD_NEW_DATE, 'date', newDate, setNewDate, errors.newDate)}
      {input(SLOT_STARTS, 'time', from, setFrom)}
      {input(SLOT_ENDS, 'time', to, setTo, errors.hours)}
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
        <p className="text-md">{enrolledLine(enrolled)}</p>
        {newDate && <p className="class-replacement__muted text-md" role="note">{postponeNote(newDate)}</p>}
      </section>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving || !ready}>{POSTPONE_CLASS_FORM}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

const TARGET = PropTypes.shape({
  courseId: PropTypes.string,
  date: PropTypes.string,
  startsAt: PropTypes.string,
  endsAt: PropTypes.string,
  postponement: PropTypes.shape({ id: PropTypes.string, reason: PropTypes.shape({}) }),
});

PostponeForm.propTypes = {
  target: TARGET.isRequired,
  roomName: PropTypes.string,
  enrolled: PropTypes.number.isRequired,
  coursesAdmin: PropTypes.shape({
    listChangeReasons: PropTypes.func,
    postponementClashes: PropTypes.func,
    postponeClass: PropTypes.func,
    repostponeClass: PropTypes.func,
  }).isRequired,
  onDone: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default function ClassPostponementPanel({
  target = null, roomName = undefined, enrolled, coursesAdmin, onClose, onChanged,
}) {
  const done = async () => {
    onClose();
    await onChanged();
  };
  return (
    <SlideOver open={Boolean(target)} title={POSTPONE_CLASS_FORM} onClose={onClose}>
      {target && (
        <PostponeForm
          key={`${target.date}|${target.startsAt}`}
          target={target}
          roomName={roomName}
          enrolled={enrolled}
          coursesAdmin={coursesAdmin}
          onDone={done}
          onCancel={onClose}
        />
      )}
    </SlideOver>
  );
}

ClassPostponementPanel.propTypes = {
  /** The class as listed: `{ courseId, date, startsAt, endsAt, postponement? }`; null: closed. */
  target: TARGET,
  /** The course's room, named in "Sigue en el …". */
  roomName: PropTypes.string,
  /** How many plans have this class. */
  enrolled: PropTypes.number.isRequired,
  coursesAdmin: PropTypes.shape({
    listChangeReasons: PropTypes.func,
    postponementClashes: PropTypes.func,
    postponeClass: PropTypes.func,
    repostponeClass: PropTypes.func,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  /** Reads the data again after a move. */
  onChanged: PropTypes.func.isRequired,
};
