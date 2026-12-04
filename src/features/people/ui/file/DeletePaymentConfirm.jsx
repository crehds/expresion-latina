/**
 * The question before deleting a payment. It takes the focus when it opens, stays busy while the
 * delete is on its way, and ignores a second press in the same instant.
 */
import PropTypes from 'prop-types';
import {
  useEffect, useId, useRef, useState,
} from 'react';

import { Button } from '../../../../components';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import {
  CANCEL,
  CONFIRM_DELETE_PERIOD,
  DELETE_QUESTION,
  deletePeriodErrorMessage,
} from '../../../membership/ui/membershipCopy';

export default function DeletePaymentConfirm({ onConfirm, onCancel }) {
  const questionId = useId();
  const groupRef = useRef(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failureCode, setFailureCode] = useState(null);

  useEffect(() => {
    groupRef.current?.focus();
  }, []);

  const handleConfirm = async () => {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFailureCode(null);
    try {
      const result = await onConfirm();
      if (!result.ok) {
        // A failure always says so: one that carries no code gets the generic message.
        setFailureCode(result.code || RESULT_CODES.UNKNOWN);
      }
    } catch {
      setFailureCode(RESULT_CODES.UNKNOWN);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div
      className="person-file__confirm"
      role="group"
      aria-labelledby={questionId}
      tabIndex={-1}
      ref={groupRef}
    >
      <p className="text-md person-file__confirm-question" id={questionId}>{DELETE_QUESTION}</p>
      {failureCode && (
        <p className="person-file__confirm-alert" role="alert">
          {deletePeriodErrorMessage(failureCode)}
        </p>
      )}
      <div className="person-file__confirm-actions">
        <Button variant="primary" disabled={busy} onClick={handleConfirm}>
          {CONFIRM_DELETE_PERIOD}
        </Button>
        <Button disabled={busy} onClick={onCancel}>{CANCEL}</Button>
      </div>
    </div>
  );
}

DeletePaymentConfirm.propTypes = {
  onConfirm: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
