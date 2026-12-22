/**
 * "¿Quitar el acuerdo con …?": asks before removing an agreement and says why it cannot when its
 * compensation was already used. One that is already gone counts as removed.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import {
  CANCEL, COMPENSATION_IN_USE, CONFIRM_REMOVE_AGREEMENT, REMOVE_AGREEMENT_QUESTION, errorMessage,
} from './coursesAdminCopy';

import './css/course-detail.css';

export default function RemoveAgreement({
  agreementId, personName, coursesAdmin, onRemoved, onCancel,
}) {
  const [message, setMessage] = useState(null);

  const remove = async () => {
    setMessage(null);
    const result = await coursesAdmin.removeAgreement(agreementId);
    if (result.ok || result.code === RESULT_CODES.NOT_FOUND) await onRemoved();
    else {
      const inUse = result.code === RESULT_CODES.IN_USE;
      setMessage(inUse ? COMPENSATION_IN_USE : errorMessage(result.code || RESULT_CODES.UNKNOWN));
    }
  };

  return (
    <>
      {message && <p className="courses-admin__alert text-md" role="alert">{message}</p>}
      <div role="group" aria-label="Confirmar acuerdo" className="course-detail__confirm">
        <p>{REMOVE_AGREEMENT_QUESTION(personName)}</p>
        <Button variant="danger" onClick={remove}>{CONFIRM_REMOVE_AGREEMENT}</Button>
        <Button onClick={onCancel}>{CANCEL}</Button>
      </div>
    </>
  );
}

RemoveAgreement.propTypes = {
  agreementId: PropTypes.string.isRequired,
  personName: PropTypes.string.isRequired,
  coursesAdmin: PropTypes.shape({ removeAgreement: PropTypes.func }).isRequired,
  onRemoved: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
