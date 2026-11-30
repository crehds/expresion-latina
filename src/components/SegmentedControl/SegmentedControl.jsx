import { useId } from 'react';
import PropTypes from 'prop-types';

import '../ChipGroup/css/chip-group.css';

/**
 * A single choice drawn as chips, such as "Agrupar por: Día · Género · Profesor":
 * a fieldset of real radios sharing one name, so the arrow keys and screen readers
 * work by construction. `onChange` gets the chosen option's value.
 */
export default function SegmentedControl({
  legend, options, value, onChange,
}) {
  const name = useId();
  return (
    <fieldset className="chip-group">
      <legend className="chip-group__legend">{legend}</legend>
      <div className="chip-group__chips">
        {options.map((option) => (
          <label className="chip-group__chip" key={option.value} htmlFor={`${name}-${option.value}`}>
            <input
              className="chip-group__input"
              id={`${name}-${option.value}`}
              type="radio"
              name={name}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="chip-group__label">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

SegmentedControl.propTypes = {
  legend: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(PropTypes.shape({
    value: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
  })).isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
};
