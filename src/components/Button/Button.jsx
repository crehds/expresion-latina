import { forwardRef } from 'react';
import PropTypes from 'prop-types';

import './css/button.css';

const Button = forwardRef(({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  className = undefined,
  children = undefined,
  ...rest
}, ref) => {
  const classes = ['button', `button--${variant}`, `button--${size}`, className]
    .filter(Boolean)
    .join(' ');
  return (
    // A design-system primitive passes native button attributes (disabled, aria-*, onClick)
    // through; type is validated by propTypes and defaults to "button".
    // eslint-disable-next-line react/button-has-type, react/jsx-props-no-spreading
    <button ref={ref} type={type} className={classes} {...rest}>{children}</button>
  );
});

Button.displayName = 'Button';

// forwardRef hides the destructuring defaults above from react/require-default-props.
/* eslint-disable react/require-default-props */
Button.propTypes = {
  variant: PropTypes.oneOf(['primary', 'secondary', 'danger', 'ghost']),
  size: PropTypes.oneOf(['md', 'sm']),
  type: PropTypes.oneOf(['button', 'submit', 'reset']),
  className: PropTypes.string,
  children: PropTypes.node,
};
/* eslint-enable react/require-default-props */

export default Button;
