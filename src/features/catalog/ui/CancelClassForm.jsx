/**
 * "Anular clase": the reason and its detail, the same form for a class of a course and for a
 * single class. `intro` goes before the reason and `children`, who it affects, after it.
 * `onSubmit({ reasonId, detail })` resolves to a result; a failure shows its `message`, or the
 * one of its code.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOverActions } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { checkReason, toReasonInput } from '../domain/classReasons';
import ClassReasonField from './ClassReasonField';
import { CANCEL, CANCEL_CLASS_FORM, errorMessage } from './coursesAdminCopy';

import './css/courses-admin.css';

export default function CancelClassForm({
  intro = null, children = null, coursesAdmin, onSubmit, onCancel,
}) {
  const [reason, setReason] = useState(toReasonInput(null));
  const [errors, setErrors] = useState({});
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (saving || !ready) return;
    const checked = checkReason(reason);
    setError(null);
    setErrors(checked.errors);
    if (Object.keys(checked.errors).length) return;
    setSaving(true);
    try {
      const result = await onSubmit(checked.value);
      if (!result.ok) setError(result.message ?? errorMessage(result.code || RESULT_CODES.UNKNOWN));
    } catch {
      setError(errorMessage(RESULT_CODES.UNKNOWN));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="courses-admin__form" noValidate aria-label={CANCEL_CLASS_FORM} onSubmit={submit}>
      {intro}
      {error && <p className="courses-admin__alert text-md" role="alert">{error}</p>}
      <ClassReasonField
        coursesAdmin={coursesAdmin}
        value={reason}
        errors={errors}
        onChange={setReason}
        onReady={setReady}
      />
      {children}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving || !ready}>{CANCEL_CLASS_FORM}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

CancelClassForm.propTypes = {
  intro: PropTypes.node,
  children: PropTypes.node,
  coursesAdmin: PropTypes.shape({ listChangeReasons: PropTypes.func }).isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
