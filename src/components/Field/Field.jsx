import { useId } from 'react';
import PropTypes from 'prop-types';

import './css/field.css';

/**
 * A label, an optional hint and error, and one control. The control is a render
 * function so any element (input, select, textarea, a group) can take the id and
 * the aria wiring; give it the `field__control` class for the shared look.
 */
export default function Field({
  label,
  hint = undefined,
  error = undefined,
  required = false,
  children,
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {required && <span className="field__required"> (obligatorio)</span>}
      </label>
      {hint && <p className="field__hint" id={hintId}>{hint}</p>}
      {children({ id, describedBy, invalid: Boolean(error) })}
      {error && <p className="field__error" id={errorId} role="alert">{error}</p>}
    </div>
  );
}

Field.propTypes = {
  label: PropTypes.string.isRequired,
  hint: PropTypes.string,
  error: PropTypes.string,
  required: PropTypes.bool,
  children: PropTypes.func.isRequired,
};
