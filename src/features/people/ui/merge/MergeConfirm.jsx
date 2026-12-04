/**
 * The step before joining two people: a dialog that says the join cannot be undone. It takes the
 * focus when it opens, closes on Escape, and ignores a second press while the join is on its way.
 * shortcut: no focus trap (the page behind stays reachable by Tab), add one if the dialog grows.
 */
import PropTypes from 'prop-types';
import {
  useEffect, useId, useRef, useState,
} from 'react';

import { Button, Modal } from '../../../../components';
import {
  BACK, CANNOT_UNDO, CLOSE, CONFIRM_YES,
} from './mergeCopy';

export default function MergeConfirm({
  title, body, onConfirm, onClose,
}) {
  const titleId = useId();
  const bodyId = useId();
  const backRef = useRef(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    backRef.current?.focus();
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    await onConfirm();
    setBusy(false);
  };

  return (
    <Modal>
      <button type="button" className="people-merge__scrim" tabIndex={-1} aria-label={CLOSE} onClick={onClose} />
      <div className="people-merge__dialog" role="alertdialog" aria-labelledby={titleId} aria-describedby={bodyId}>
        <h2 className="heading-sm" id={titleId}>{title}</h2>
        <p id={bodyId}>
          {`${body} `}
          <strong>{CANNOT_UNDO}</strong>
        </p>
        <div className="people-merge__actions">
          <Button variant="primary" disabled={busy} onClick={confirm}>{CONFIRM_YES}</Button>
          <Button ref={backRef} disabled={busy} onClick={onClose}>{BACK}</Button>
        </div>
      </div>
    </Modal>
  );
}

MergeConfirm.propTypes = {
  title: PropTypes.string.isRequired,
  body: PropTypes.string.isRequired,
  onConfirm: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
