/** A labelled control of these forms: an input, a textarea or a select inside a Field. */
import PropTypes from 'prop-types';

import { Field } from '../../../components';

export default function ControlField({
  label, hint = undefined, error = undefined, as: Control = 'input', ...props
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {({ id, describedBy, invalid }) => (
        <Control
          className="field__control"
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          // eslint-disable-next-line react/jsx-props-no-spreading
          {...props}
        />
      )}
    </Field>
  );
}

ControlField.propTypes = {
  label: PropTypes.string.isRequired,
  hint: PropTypes.string,
  error: PropTypes.string,
  as: PropTypes.oneOf(['input', 'textarea', 'select']),
};
