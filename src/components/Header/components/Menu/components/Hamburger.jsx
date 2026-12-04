import { forwardRef } from 'react';
import PropTypes from 'prop-types';

import '../css/hamburger.css';

/**
 * Opens the drawer on a tablet or a phone. It is not rendered at all on a
 * desktop, where the links are already in the bar.
 *
 * A button rather than an <i> with a role: it was a non-focusable element
 * carrying role="button", which meant the keyboard could reach it only because
 * of a hand-added tabIndex and it never announced its state.
 */
const Hamburger = forwardRef(({ isOpen, onToggle }, ref) => (
  <button
    ref={ref}
    type="button"
    className="hamburger"
    onClick={onToggle}
    aria-expanded={isOpen}
    aria-controls="main-menu"
    aria-label={isOpen ? 'Cerrar menú' : 'Abrir menú'}
  >
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d={isOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 6h16M4 12h16M4 18h16'} />
    </svg>
  </button>
));

Hamburger.displayName = 'Hamburger';

Hamburger.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onToggle: PropTypes.func.isRequired,
};

export default Hamburger;
