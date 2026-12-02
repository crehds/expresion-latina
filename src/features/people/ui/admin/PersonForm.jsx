/**
 * The form of one person (S2, S3, S13): first and last name are the only required data. Every
 * error shows at once; a possible duplicate (same email or phone) warns with a link to that
 * person's file, and the next save goes through. A person with an account keeps their name and
 * email, so only phone, DNI and the marketing consent change. `onSave(fields)` resolves to a
 * result.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';

import { Button, SlideOverActions } from '../../../../components';
import * as copy from './peopleAdminCopy';
import validatePerson from './personValidation';

const text = (value) => value ?? '';

// The mockup's field: a bold label with its "(obligatorio)" or "(opcional)" mark in gray, and the
// error under the control with a warning icon. The shared Field has no optional mark.
function WarnIcon() {
  return (
    <svg className="people-warn" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5" />
      <path d="M12 18v.5" />
    </svg>
  );
}

function PersonField({
  label, mark, error = undefined, children,
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="field people-field">
      <label className="field__label people-field__label" htmlFor={id}>
        {label}
        {mark && (
          <>
            {' '}
            <span className="field__required">{mark}</span>
          </>
        )}
      </label>
      {children({ id, describedBy: error ? errorId : undefined, invalid: Boolean(error) })}
      {error && (
        <p className="field__error people-field__error" id={errorId} role="alert">
          <WarnIcon />
          {error}
        </p>
      )}
    </div>
  );
}

PersonField.propTypes = {
  label: PropTypes.string.isRequired,
  mark: PropTypes.string.isRequired,
  error: PropTypes.string,
  children: PropTypes.func.isRequired,
};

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

  return (
    <form className="people-form" noValidate onSubmit={submit}>
      <p className="text-md people-muted">{hasAccount ? copy.ACCOUNT_HINT : copy.REQUIRED_HINT}</p>
      {message && <p className="text-md" role="alert">{message}</p>}
      <PersonField label={copy.FIRST_NAME} mark={hasAccount ? '' : copy.REQUIRED} error={errors.firstName}>
        {({ id, describedBy, invalid }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} aria-invalid={invalid} disabled={hasAccount} value={values.firstName} onChange={setField('firstName')} />
        )}
      </PersonField>
      <PersonField label={copy.LAST_NAME} mark={hasAccount ? '' : copy.REQUIRED} error={errors.lastName}>
        {({ id, describedBy, invalid }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} aria-invalid={invalid} disabled={hasAccount} value={values.lastName} onChange={setField('lastName')} />
        )}
      </PersonField>
      <PersonField label={copy.PHONE} mark={copy.OPTIONAL} error={errors.phone}>
        {({ id, describedBy, invalid }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} aria-invalid={invalid} type="tel" value={values.phone} onChange={setField('phone')} />
        )}
      </PersonField>
      {duplicates.length > 0 && (
        <div className="people-form__duplicate" role="status">
          <p className="people-form__duplicate-title">
            <WarnIcon />
            <strong>{copy.DUPLICATE_TITLE}</strong>
          </p>
          <p className="people-form__duplicate-text">{copy.duplicateText(duplicates)}</p>
          <ul className="people-form__duplicate-list">
            {duplicates.map((duplicate) => (
              <li key={duplicate.id}>
                <Link className="people-form__duplicate-link" to={`/admin/people/${duplicate.id}`}>{copy.seeFile(duplicate.fullName)}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <PersonField label={copy.DNI} mark={copy.OPTIONAL} error={errors.dni}>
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
      </PersonField>
      <PersonField label={copy.EMAIL} mark={copy.OPTIONAL} error={errors.email}>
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
      </PersonField>
      <div className="people-form__marketing">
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
        <div className="people-form__marketing-text">
          <label className="people-form__check" htmlFor="people-marketing">{copy.MARKETING_LABEL}</label>
          <p className="field__hint" id="people-marketing-hint">{copy.MARKETING_HINT}</p>
        </div>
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
