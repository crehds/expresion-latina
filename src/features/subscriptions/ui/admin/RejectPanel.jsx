/** Rejecting a pending request: an optional reason the person will read in Mi cuenta (S8). */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, Field, SlideOver, SlideOverActions,
} from '../../../../components';
import { formatDateOnlyOrNull } from '../../../../shared/dateOnly';
import { todayInLima } from '../../../../shared/limaCalendar';
import { STATE_LABEL, formatSoles } from '../subscriptionsCopy';
import {
  CANCEL, DELETED_PERSON, REASON_HINT, REASON_LABEL, REASON_TOO_LONG, REJECT_TITLE, errorMessage,
} from './adminCopy';
import { subscriptionShape } from './shapes';

const MAX_REASON = 500;

function RejectForm({
  row, asked, onReject, onCancel,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [failure, setFailure] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    const tooLong = reason.trim().length > MAX_REASON;
    setError(tooLong ? REASON_TOO_LONG : null);
    if (tooLong) return;
    setSaving(true);
    const result = await onReject(row, reason.trim());
    setSaving(false);
    if (!result.ok) setFailure(errorMessage(result.code));
  };

  return (
    <form className="admin-subscriptions__form" noValidate aria-label={REJECT_TITLE} onSubmit={submit}>
      <dl className="admin-subscriptions__facts">
        <dt>Pidió</dt>
        <dd>{asked.title}</dd>
        {asked.plan && (
          <>
            <dt>Plan</dt>
            <dd>{asked.plan}</dd>
          </>
        )}
        {row.amount !== null && (
          <>
            <dt>Precio</dt>
            <dd className="admin-subscriptions__price">{formatSoles(row.amount)}</dd>
          </>
        )}
      </dl>
      <Field label={REASON_LABEL} hint={REASON_HINT} error={error ?? undefined}>
        {({ id, describedBy, invalid }) => (
          <textarea
            id={id}
            className="field__control"
            rows={3}
            value={reason}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </Field>
      {failure && <p className="admin-subscriptions__alert" role="alert">{failure}</p>}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{REJECT_TITLE}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

export default function RejectPanel({
  row = null, asked = { title: '', plan: '' }, onReject, onClose,
}) {
  return (
    <SlideOver
      open={Boolean(row)}
      title={REJECT_TITLE}
      subtitle={row && `${row.personFullName ?? DELETED_PERSON} · ${STATE_LABEL.pending} desde el ${formatDateOnlyOrNull(todayInLima(new Date(row.createdAt)))}`}
      onClose={onClose}
    >
      {row && (
        <RejectForm key={row.id} row={row} asked={asked} onReject={onReject} onCancel={onClose} />
      )}
    </SlideOver>
  );
}

RejectForm.propTypes = {
  row: subscriptionShape.isRequired,
  asked: PropTypes.shape({ title: PropTypes.string, plan: PropTypes.string }).isRequired,
  onReject: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

RejectPanel.propTypes = {
  row: subscriptionShape,
  asked: PropTypes.shape({ title: PropTypes.string, plan: PropTypes.string }),
  onReject: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
