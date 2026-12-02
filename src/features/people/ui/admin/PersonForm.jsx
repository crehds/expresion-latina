/**
 * The form of one person (S2, S3, S13): first and last name are the only required data. Every
 * error shows at once; a possible duplicate (same email or phone) warns with a link to that
 * person's file, and the next save goes through. A person with an account keeps their name and
 * email, so only phone, DNI and the marketing consent change. `onSave(fields)` resolves to a
 * result.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import {
  Button, Field, SlideOverActions,
} from '../../../../components';
import * as copy from './peopleAdminCopy';
import validatePerson from './personValidation';

const text = (value) => value ?? '';

export default function PersonForm({
  person = undefined, findDuplicates, onSave, onCancel, onRemove = undefined,
}) {
  const hasAccount = Boolean(person?.accountId);
  const [values, setValues] = useState(() => ({
    firstName: text(person?.firstName),
    lastName: text(person?.lastName),
    phone: text(person?.phone),
    dni: text(person?.dni),
    email: text(person?.email),
    marketing: Boolean(person?.marketingGranted),
  }));
  const [errors, setErrors] = useState({});
  const [duplicates, setDuplicates] = useState([]);
  // The phone and email the administrator already saw the warning for.
  const [warnedFor, setWarnedFor] = useState(null);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const submit = async (event) => {
    event.preventDefault();
    const found = validatePerson(values, hasAccount);
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length > 0) return;
    const phone = values.phone.trim() || null;
    const email = hasAccount ? null : values.email.trim() || null;
    setSaving(true);
    const key = `${email}|${phone}`;
    if ((phone || email) && warnedFor !== key) {
      const result = await findDuplicates({ email, phone, excludeId: person?.id });
      if (result.ok && result.data.length > 0) {
        setDuplicates(result.data);
        setWarnedFor(key);
        setSaving(false);
        return;
      }
    }
    setDuplicates([]);
    const initial = Boolean(person?.marketingGranted);
    const saved = await onSave({
      ...(person ? { id: person.id } : {}),
      firstName: hasAccount ? null : values.firstName.trim(),
      lastName: hasAccount ? null : values.lastName.trim(),
      phone,
      dni: values.dni.trim() || null,
      email,
      // true grants, false withdraws, null leaves the consent as it is.
      marketing: values.marketing === initial ? null : values.marketing,
    });
    setSaving(false);
    if (!saved.ok) setMessage(copy.errorMessage(saved.code));
  };

  const optional = (label) => `${label} ${copy.OPTIONAL}`;
  return (
    <form className="people-form" noValidate onSubmit={submit}>
      <p className="text-md">{hasAccount ? copy.ACCOUNT_HINT : copy.REQUIRED_HINT}</p>
      {message && <p className="text-md" role="alert">{message}</p>}
      <Field label={copy.FIRST_NAME} required={!hasAccount} error={errors.firstName}>
        {({ id, describedBy, invalid }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} aria-invalid={invalid} disabled={hasAccount} value={values.firstName} onChange={setField('firstName')} />
        )}
      </Field>
      <Field label={copy.LAST_NAME} required={!hasAccount} error={errors.lastName}>
        {({ id, describedBy, invalid }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} aria-invalid={invalid} disabled={hasAccount} value={values.lastName} onChange={setField('lastName')} />
        )}
      </Field>
      <Field label={optional(copy.PHONE)} error={errors.phone}>
        {({ id, describedBy, invalid }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} aria-invalid={invalid} type="tel" value={values.phone} onChange={setField('phone')} />
        )}
      </Field>
      {duplicates.length > 0 && (
        <div className="people-form__duplicate" role="status">
          <p className="text-md"><strong>{copy.DUPLICATE_TITLE}</strong></p>
          <p className="text-md">{copy.DUPLICATE_TEXT}</p>
          <ul>
            {duplicates.map((duplicate) => (
              <li key={duplicate.id}>
                <Link to={`/admin/people/${duplicate.id}`}>{copy.seeFile(duplicate.fullName)}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Field label={optional(copy.DNI)} error={errors.dni}>
        {({ id, describedBy, invalid }) => (
          <input
            className="field__control"
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            inputMode="numeric"
            value={values.dni}
            onChange={setField('dni')}
          />
        )}
      </Field>
      <Field label={optional(copy.EMAIL)} error={errors.email}>
        {({ id, describedBy, invalid }) => (
          <input
            className="field__control"
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            type="email"
            disabled={hasAccount}
            value={values.email}
            onChange={setField('email')}
          />
        )}
      </Field>
      <div className="people-form__marketing">
        <label className="people-form__check" htmlFor="people-marketing">
          <input
            id="people-marketing"
            type="checkbox"
            checked={values.marketing}
            aria-describedby="people-marketing-hint"
            onChange={(event) => setValues((previous) => ({
              ...previous,
              marketing: event.target.checked,
            }))}
          />
          {copy.MARKETING_LABEL}
        </label>
        <p className="field__hint" id="people-marketing-hint">{copy.MARKETING_HINT}</p>
      </div>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{copy.SAVE}</Button>
        <Button disabled={saving} onClick={onCancel}>{copy.CANCEL}</Button>
        {onRemove && <Button variant="danger" disabled={saving} onClick={onRemove}>{copy.DELETE}</Button>}
      </SlideOverActions>
    </form>
  );
}

PersonForm.propTypes = {
  person: PropTypes.shape({
    id: PropTypes.string.isRequired,
    accountId: PropTypes.string,
    firstName: PropTypes.string,
    lastName: PropTypes.string,
    phone: PropTypes.string,
    dni: PropTypes.string,
    email: PropTypes.string,
    marketingGranted: PropTypes.bool,
  }),
  findDuplicates: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  /** Only when editing a person without an account. */
  onRemove: PropTypes.func,
};
