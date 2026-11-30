import { useId } from 'react';
import PropTypes from 'prop-types';

import '../Field/css/field.css';
import './css/search-field.css';

/**
 * A labelled search box that filters a list as the admin types: `onChange` gets
 * the text. `hideLabel` keeps the label for screen readers only.
 */
export default function SearchField({
  label, value, onChange, hideLabel = false,
}) {
  const id = useId();
  return (
    <div className="search-field">
      <label className={hideLabel ? 'sr-only' : 'field__label'} htmlFor={id}>{label}</label>
      <input
        id={id}
        className="field__control"
        type="search"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

SearchField.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  hideLabel: PropTypes.bool,
};
