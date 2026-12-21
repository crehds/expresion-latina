/**
 * "Anular esa clase", under the class a rental clashes with: it asks for the reason, as every
 * cancellation does (odd/tasks/class-reasons S1 S3), and the same button then cancels the class.
 */
import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';

import { Button } from '../../../components';
import { checkReason, toReasonInput } from '../../catalog/domain/classReasons';
import ClassReasonField from '../../catalog/ui/ClassReasonField';
import { CANCEL_CLASS } from './rentalsAdminCopy';

export default function CancelClashingClass({ coursesAdmin, busy, onCancelClass }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(toReasonInput(null));
  const [errors, setErrors] = useState({});
  const [ready, setReady] = useState(false);
  const group = useRef(null);

  useEffect(() => { if (open) group.current.focus(); }, [open]);

  if (!open) {
    return <Button size="sm" disabled={busy} onClick={() => setOpen(true)}>{CANCEL_CLASS}</Button>;
  }

  const cancel = () => {
    const checked = checkReason(reason);
    setErrors(checked.errors);
    if (Object.keys(checked.errors).length === 0) onCancelClass(checked.value);
  };

  return (
    <div className="rentals-form__cancel-class" role="group" aria-label={CANCEL_CLASS} ref={group} tabIndex={-1}>
      <ClassReasonField
        coursesAdmin={coursesAdmin}
        value={reason}
        errors={errors}
        onChange={setReason}
        onReady={setReady}
      />
      <Button size="sm" disabled={busy || !ready} onClick={cancel}>{CANCEL_CLASS}</Button>
    </div>
  );
}

CancelClashingClass.propTypes = {
  coursesAdmin: PropTypes.shape({ listChangeReasons: PropTypes.func }).isRequired,
  busy: PropTypes.bool.isRequired,
  /** Receives the reason: `{ reasonId, detail }`. */
  onCancelClass: PropTypes.func.isRequired,
};
