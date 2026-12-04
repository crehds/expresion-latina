/**
 * The form of one holiday: a new one (a real date not already on the list, and a
 * name) or the rename of one, whose day is its key and never changes. Checks the
 * fields before `onSave({ day, name })`, which resolves to a result; a refusal
 * shows the fixed message of its code.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { isIsoDate } from '../../../shared/limaCalendar';
import * as copy from './holidaysAdminCopy';

import './css/holidays-admin.css';

export default function HolidaysAdminForm({
  holiday = undefined, holidays, onSave, onCancel,
}) {
  const [day, setDay] = useState(holiday?.day ?? '');
  const [name, setName] = useState(holiday?.name ?? '');
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const validate = () => {
    if (!holiday && !isIsoDate(day)) return copy.DAY_INVALID;
    if (!holiday && holidays.some((row) => row.day === day)) return copy.DAY_TAKEN;
    if (!name.trim()) return copy.NAME_REQUIRED;
    if (name.trim().length > 120) return copy.NAME_TOO_LONG;
    return null;
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate();
    setMessage(problem);
    if (problem) return;
    setSaving(true);
    const result = await onSave({ day, name: name.trim() });
    setSaving(false);
    if (!result.ok) setMessage(copy.saveErrorMessage(result.code));
  };

  return (
    <form className="holidays-admin-form" noValidate onSubmit={submit}>
      {message && <p role="alert">{message}</p>}
      <Field label={copy.DAY_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={day} disabled={Boolean(holiday)} onChange={(event) => setDay(event.target.value)} />
        )}
      </Field>
      <Field label={copy.NAME_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} value={name} onChange={(event) => setName(event.target.value)} />
        )}
      </Field>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>
          {holiday ? copy.SAVE : copy.ADD}
        </Button>
        <Button disabled={saving} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

HolidaysAdminForm.propTypes = {
  holiday: PropTypes.shape({ day: PropTypes.string.isRequired, name: PropTypes.string.isRequired }),
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string.isRequired })).isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
