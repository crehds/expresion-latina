import { useId } from 'react';
import PropTypes from 'prop-types';

import './css/chip-group.css';

/**
 * A multi-select as toggleable chips: a fieldset of real checkboxes, so the
 * keyboard and screen readers work by construction. A newly selected value is
 * appended, so the caller sees the selection order; sort it yourself if needed.
 */
export default function ChipGroup({
  legend,
  options,
  value,
  onChange,
  hint = undefined,
  error = undefined,
  size = 'md',
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  const toggle = (optionValue) => onChange(
    value.includes(optionValue)
      ? value.filter((item) => item !== optionValue)
      : [...value, optionValue],
  );

  return (
    <fieldset className={`chip-group chip-group--${size}`} aria-describedby={describedBy}>
      <legend className="chip-group__legend">{legend}</legend>
      {hint && <p className="chip-group__hint" id={hintId}>{hint}</p>}
      <div className="chip-group__chips">
        {options.map((option) => (
          <label className="chip-group__chip" key={option.value} htmlFor={`${id}-${option.value}`}>
            <input
              className="chip-group__input"
              id={`${id}-${option.value}`}
              type="checkbox"
              checked={value.includes(option.value)}
              onChange={() => toggle(option.value)}
            />
            <span className="chip-group__label">{option.label}</span>
          </label>
        ))}
      </div>
      {error && <p className="chip-group__error" id={errorId} role="alert">{error}</p>}
    </fieldset>
  );
}

ChipGroup.propTypes = {
  legend: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(PropTypes.shape({
    value: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
  })).isRequired,
  value: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  hint: PropTypes.string,
  error: PropTypes.string,
  size: PropTypes.oneOf(['md', 'sm']),
};
