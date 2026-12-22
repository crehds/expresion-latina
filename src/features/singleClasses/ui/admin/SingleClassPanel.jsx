/**
 * The panel that creates a single class, and edits one when `klass` is given (S6, S7, S12): name,
 * genre, teacher, day, hours, price and places. Every error shows at once and the first wrong field
 * takes the focus. A holiday only warns. Before saving it asks the room what is in the way: a clash
 * is a blocking message and the button stays off; a refusal of the save for the same reason shows
 * the same message. `onSave(fields)` resolves to a result. Once somebody signed up, the date and
 * the hours change only by postponing the class, which keeps the reason and tells them.
 */
import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';

import {
  Button, Field, SlideOver, SlideOverActions,
} from '../../../../components';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import {
  blankValues, clashLine, holidayOn, toFields, validateClass, valuesOf,
} from '../../domain/admin/classModel';
import * as copy from './singleClassesCopy';

import './css/single-classes-admin.css';

const FIELD_ORDER = ['name', 'genreId', 'teacherId', 'day', 'startsAt', 'endsAt', 'price', 'places'];
const HOURS = /^\d{2}:\d{2}$/;

function ClassForm({
  klass = undefined, genres, teachers, holidays, admin, onSave, onCancel,
}) {
  const formRef = useRef(null);
  const editing = Boolean(klass);
  const dateLocked = klass?.taken > 0;
  const [values, setValues] = useState(
    () => (klass ? valuesOf(klass) : blankValues()),
  );
  const [errors, setErrors] = useState({});
  const [clash, setClash] = useState(null);
  const [failure, setFailure] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (field) => (event) => setValues(
    (previous) => ({ ...previous, [field]: event.target.value }),
  );

  const { day, startsAt, endsAt } = values;
  const asks = Boolean(day && HOURS.test(startsAt) && HOURS.test(endsAt) && startsAt < endsAt);
  useEffect(() => {
    setClash(null);
    if (!asks) return undefined;
    let current = true;
    admin.clashes({
      day, startsAt, endsAt, excludeId: klass?.id,
    }).then((result) => {
      if (current && result.ok) setClash(result.data[0] ?? null);
    });
    return () => { current = false; };
  }, [admin, asks, day, startsAt, endsAt, klass?.id]);

  const holiday = holidayOn(day, holidays);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    const found = validateClass(values, { taken: klass?.taken ?? 0 });
    setErrors(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) {
      formRef.current.querySelector(`[data-field="${first}"]`)?.focus();
      return;
    }
    setSaving(true);
    const result = await onSave({ ...toFields(values), id: klass?.id });
    setSaving(false);
    if (result.ok) return;
    if (result.code === RESULT_CODES.OVERLAP) {
      const asked = await admin.clashes({
        day, startsAt, endsAt, excludeId: klass?.id,
      });
      if (asked.ok && asked.data[0]) setClash(asked.data[0]);
      else setFailure(copy.CLASH_FALLBACK);
      return;
    }
    setFailure(copy.saveFailure(result.code));
  };

  const text = (field, extra = {}) => (
    <Field
      label={copy.FIELDS[field]}
      hint={extra.hint}
      error={errors[field] ? (extra.message ?? copy.fieldError(field, errors[field])) : undefined}
    >
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          data-field={field}
          className="field__control"
          type={extra.type ?? 'text'}
          inputMode={extra.inputMode}
          value={values[field]}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          disabled={extra.disabled}
          onChange={set(field)}
        />
      )}
    </Field>
  );
  const select = (field, options) => (
    <Field label={copy.FIELDS[field]} error={errors[field] ? copy.ERRORS[field] : undefined}>
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          data-field={field}
          className="field__control"
          value={values[field]}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          onChange={set(field)}
        >
          <option value="">{copy.CHOOSE}</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>{option.name}</option>
          ))}
        </select>
      )}
    </Field>
  );

  const title = editing ? copy.PANEL_EDIT : copy.PANEL_NEW;
  return (
    <form
      ref={formRef}
      className="single-class-form"
      noValidate
      aria-label={title}
      onSubmit={submit}
    >
      <p className="field__hint">{copy.PANEL_HINT}</p>
      {text('name')}
      <div className="single-class-form__pair">
        {select('genreId', genres)}
        {select('teacherId', teachers)}
      </div>
      {text('day', { type: 'date', disabled: dateLocked, hint: dateLocked ? copy.DATE_LOCKED : undefined })}
      {holiday && (
        <div className="single-class-form__warning" role="alert">
          {copy.holidayLines(day, holiday.name).map((line) => (
            <p className="text-md" key={line}>{line}</p>
          ))}
        </div>
      )}
      <div className="single-class-form__pair">
        {text('startsAt', { type: 'time', disabled: dateLocked })}
        {text('endsAt', { type: 'time', disabled: dateLocked })}
      </div>
      {clash && (
        <div className="single-class-form__clash" role="alert">
          <p className="text-md">{clashLine(clash)}</p>
          <p className="text-md">{copy.CLASH_HELP}</p>
        </div>
      )}
      <div className="single-class-form__pair">
        {text('price', { inputMode: 'decimal', hint: copy.PRICE_HINT })}
        {text('places', {
          inputMode: 'numeric',
          hint: copy.PLACES_HINT,
          message: errors.places === 'taken' ? copy.takenError(klass?.taken) : undefined,
        })}
      </div>
      {failure && <p className="single-class-form__clash text-md" role="alert">{failure}</p>}
      {clash && <p className="field__hint">{copy.BLOCKED_HINT}</p>}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving || Boolean(clash)}>
          {editing ? copy.SAVE : copy.CREATE}
        </Button>
        <Button disabled={saving} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

const namedList = PropTypes.arrayOf(
  PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }),
);
const classShape = PropTypes.shape({ id: PropTypes.string, taken: PropTypes.number });

const holidaysShape = PropTypes.arrayOf(
  PropTypes.shape({ day: PropTypes.string, name: PropTypes.string }),
);
const adminShape = PropTypes.shape({ clashes: PropTypes.func });

ClassForm.propTypes = {
  klass: classShape,
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  holidays: holidaysShape.isRequired,
  admin: adminShape.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

/** `open` shows the panel; the form is mounted anew each time, so it starts blank or filled. */
export default function SingleClassPanel({
  open, klass = undefined, genres, teachers, holidays, admin, onSave, onClose,
}) {
  return (
    <SlideOver open={open} title={klass ? copy.PANEL_EDIT : copy.PANEL_NEW} onClose={onClose}>
      {open && (
        <ClassForm
          key={klass?.id ?? 'new'}
          klass={klass}
          genres={genres}
          teachers={teachers}
          holidays={holidays}
          admin={admin}
          onSave={onSave}
          onCancel={onClose}
        />
      )}
    </SlideOver>
  );
}

SingleClassPanel.propTypes = {
  open: PropTypes.bool.isRequired,
  klass: classShape,
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  holidays: holidaysShape.isRequired,
  admin: adminShape.isRequired,
  onSave: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
