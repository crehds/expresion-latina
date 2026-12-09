import {
  useEffect, useId, useRef, useState,
} from 'react';
import PropTypes from 'prop-types';

import Button from '../Button/Button';

import './css/slide-over.css';

// Safety net: if no animation event arrives (display none, tab hidden), still close.
const EXIT_FALLBACK_MS = 400;

const reducedMotion = () => (
  typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches
);

// jsdom, and old browsers, have no showModal/close: toggle the attribute instead.
const show = (dialog) => (typeof dialog.showModal === 'function'
  ? dialog.showModal() : dialog.setAttribute('open', ''));
const hide = (dialog) => (typeof dialog.close === 'function'
  ? dialog.close() : dialog.removeAttribute('open'));

/**
 * A panel that slides in from the right over a dimmed page, on the native
 * <dialog>. The parent owns `open`: Esc and the close button only call `onClose`.
 */
export default function SlideOver({
  open,
  title,
  subtitle = undefined,
  onClose,
  footer = undefined,
  children = undefined,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const openerRef = useRef(null);
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open) {
      openerRef.current = document.activeElement;
      dialog.removeAttribute('data-closing');
      setVisible(true);
      if (!dialog.open) show(dialog);
      closeRef.current.focus();
      return undefined;
    }
    if (!dialog.open) return undefined;

    let timer;
    const finish = () => {
      clearTimeout(timer);
      dialog.removeEventListener('animationend', finish);
      dialog.removeAttribute('data-closing');
      hide(dialog);
      setVisible(false);
      if (openerRef.current?.isConnected) openerRef.current.focus();
    };
    if (reducedMotion()) {
      finish();
      return undefined;
    }
    dialog.setAttribute('data-closing', '');
    dialog.addEventListener('animationend', finish);
    timer = setTimeout(finish, EXIT_FALLBACK_MS);
    return () => {
      clearTimeout(timer);
      dialog.removeEventListener('animationend', finish);
    };
  }, [open]);

  const handleCancel = (event) => {
    event.preventDefault();
    onClose();
  };

  return (
    // A backdrop click is a pointer shortcut; keyboard users already close with Esc
    // (the cancel event) and the "Cerrar" button.
    /* eslint-disable-next-line jsx-a11y/click-events-have-key-events,
       jsx-a11y/no-noninteractive-element-interactions */
    <dialog
      ref={dialogRef}
      className="slide-over"
      aria-labelledby={titleId}
      onCancel={handleCancel}
      // The header, body and footer cover the panel, so a click whose target is the
      // dialog itself landed on the backdrop: a click outside closes like Esc.
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <header className="slide-over__header">
        <div className="slide-over__heading">
          <h2 className="heading-xs slide-over__title" id={titleId}>{title}</h2>
          {visible && subtitle && <p className="slide-over__subtitle">{subtitle}</p>}
        </div>
        <Button ref={closeRef} onClick={onClose}>Cerrar</Button>
      </header>
      {visible && <div className="slide-over__body">{children}</div>}
      {visible && footer && <footer className="slide-over__footer">{footer}</footer>}
    </dialog>
  );
}

/**
 * The buttons of a form inside the panel: they sit at the panel's bottom edge, short
 * form or long (the fields scroll above them). Put it last in the form, so a submit still submits.
 * (`footer` above is for actions that belong to no form.)
 */
export function SlideOverActions({ children }) {
  return <div className="slide-over__actions">{children}</div>;
}

SlideOverActions.propTypes = { children: PropTypes.node.isRequired };

SlideOver.propTypes = {
  open: PropTypes.bool.isRequired,
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.node,
  onClose: PropTypes.func.isRequired,
  footer: PropTypes.node,
  children: PropTypes.node,
};
