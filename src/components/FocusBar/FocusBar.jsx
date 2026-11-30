import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import './css/focus-bar.css';

const linkShape = PropTypes.shape({
  label: PropTypes.string.isRequired,
  to: PropTypes.string.isRequired,
});

/**
 * The top of a focused view (odd/tasks/admin-polish S11): a link `back` to the
 * overview, then every group of the same grouping (`items`) as a link, the
 * `current` one marked, so the admin switches without going back. `steps` (the
 * words of the previous and next links) adds them, for groups with an order (days).
 */
export default function FocusBar({
  label, back, items, current, steps = undefined,
}) {
  const index = items.findIndex((item) => item.key === current);
  const previous = steps && index > 0 ? items[index - 1] : null;
  const next = steps && index >= 0 ? items[index + 1] : null;

  return (
    <nav className="focus-bar" aria-label={label}>
      <Link className="focus-bar__back" to={back.to}>
        <span aria-hidden="true">‹ </span>
        {back.label}
      </Link>
      <div className="focus-bar__strip">
        {previous && (
          <Link className="focus-bar__step" to={previous.to}>
            <span aria-hidden="true">‹ </span>
            {steps.previous}
          </Link>
        )}
        <ul className="focus-bar__items">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                className="focus-bar__item"
                to={item.to}
                aria-current={item.key === current ? 'page' : undefined}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        {next && (
          <Link className="focus-bar__step" to={next.to}>
            {steps.next}
            <span aria-hidden="true"> ›</span>
          </Link>
        )}
      </div>
    </nav>
  );
}

FocusBar.propTypes = {
  label: PropTypes.string.isRequired,
  back: linkShape.isRequired,
  items: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  })).isRequired,
  current: PropTypes.string.isRequired,
  steps: PropTypes.shape({
    previous: PropTypes.string.isRequired,
    next: PropTypes.string.isRequired,
  }),
};
