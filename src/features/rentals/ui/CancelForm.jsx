/**
 * Asks to confirm a cancellation with an optional reason (S10, A6). With `from`
 * (a repeating rental) it also asks the date the rental stops occurring on,
 * today by default. `onConfirm({ reason, from })` resolves to a result.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { isIsoDate } from '../../../shared/limaCalendar';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

export default function CancelForm({
  from = undefined, onConfirm, onClose,
}) {
  const [values, setValues] = useState({ reason: '', from: from ?? '' });
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const submit = async (event) => {
    event.preventDefault();
    const reason = values.reason.trim();
    let problem = null;
    if (from !== undefined && !isIsoDate(values.from)) problem = copy.CANCEL_FROM_INVALID;
    else if (reason.length > 500) problem = copy.REASON_TOO_LONG;
    setMessage(problem);
    if (problem) return;
    setBusy(true);
    const result = await onConfirm({ reason: reason || null, from: values.from });
    setBusy(false);
    if (!result.ok) setMessage(copy.errorMessage(result.code));
  };

  return (
    <form className="rentals-form" noValidate onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      {from !== undefined && (
        <Field label={copy.CANCEL_FROM_LABEL}>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={values.from} onChange={setField('from')} />
          )}
        </Field>
      )}
      <Field label={copy.REASON_LABEL} hint={copy.REASON_HINT}>
        {({ id, describedBy }) => (
          <textarea className="field__control" id={id} aria-describedby={describedBy} value={values.reason} onChange={setField('reason')} />
        )}
      </Field>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={busy}>{copy.CONFIRM_CANCEL}</Button>
        <Button disabled={busy} onClick={onClose}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

CancelForm.propTypes = {
  from: PropTypes.string,
  onConfirm: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
