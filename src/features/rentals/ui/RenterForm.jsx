/**
 * The form of one renter (S5): a name and optional contact data, with the length
 * limits of the schema. `onSave(fields)` resolves to a result; a refusal shows
 * the fixed message of its code.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import * as copy from './rentalsAdminCopy';
import * as renters from './rentersCopy';

import './css/rentals-admin.css';
import './css/renters.css';

const text = (value) => value ?? '';

function validate(values) {
  const name = values.name.trim();
  if (!name) return copy.NAME_REQUIRED;
  if (name.length > 120) return copy.NAME_TOO_LONG;
  if (values.phone.trim().length > 40) return copy.PHONE_TOO_LONG;
  const email = values.email.trim();
  if (email && (email.length < 3 || email.length > 254)) return copy.EMAIL_INVALID;
  if (values.note.trim().length > 500) return copy.NOTE_TOO_LONG;
  return null;
}

export default function RenterForm({
  renter = undefined, onSave, onCancel, onRemove = undefined,
}) {
  const [values, setValues] = useState(() => ({
    name: text(renter?.name),
    phone: text(renter?.phone),
    email: text(renter?.email),
    note: text(renter?.note),
  }));
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate(values);
    setMessage(problem);
    if (problem) return;
    setSaving(true);
    const result = await onSave({
      name: values.name.trim(),
      phone: values.phone.trim() || null,
      email: values.email.trim() || null,
      note: values.note.trim() || null,
    });
    setSaving(false);
    if (!result.ok) setMessage(copy.errorMessage(result.code));
  };

  return (
    <form className="rentals-form" noValidate onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      <fieldset className="rentals-form__group">
        <legend className="rentals-form__legend">{renters.WHO_GROUP}</legend>
        <Field label={copy.NAME_LABEL} required>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} value={values.name} onChange={setField('name')} />
          )}
        </Field>
      </fieldset>
      <fieldset className="rentals-form__group">
        <legend className="rentals-form__legend">{renters.CONTACT_GROUP}</legend>
        <Field label={copy.PHONE_LABEL}>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} type="tel" value={values.phone} onChange={setField('phone')} />
          )}
        </Field>
        <Field label={copy.EMAIL_LABEL}>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} type="email" value={values.email} onChange={setField('email')} />
          )}
        </Field>
      </fieldset>
      <fieldset className="rentals-form__group">
        <legend className="rentals-form__legend">{renters.REMEMBER_GROUP}</legend>
        <Field label={copy.NOTE_LABEL}>
          {({ id, describedBy }) => (
            <textarea className="field__control" id={id} aria-describedby={describedBy} value={values.note} onChange={setField('note')} />
          )}
        </Field>
      </fieldset>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>
          {renter ? copy.SAVE : copy.CREATE_RENTER}
        </Button>
        <Button disabled={saving} onClick={onCancel}>{copy.CANCEL}</Button>
        {onRemove && <Button variant="danger" disabled={saving} onClick={onRemove}>{copy.DELETE}</Button>}
      </SlideOverActions>
    </form>
  );
}

RenterForm.propTypes = {
  renter: PropTypes.shape({
    name: PropTypes.string.isRequired,
    phone: PropTypes.string,
    email: PropTypes.string,
    note: PropTypes.string,
  }),
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  /** Only when editing: deletes the renter. */
  onRemove: PropTypes.func,
};
