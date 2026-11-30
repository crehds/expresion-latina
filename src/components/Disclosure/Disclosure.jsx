import PropTypes from 'prop-types';

import './css/disclosure.css';

/**
 * A collapsible group on the native <details>: closed it shows only its one-line
 * `summary` (text or a few inline elements), and its content when opened. `open` sets
 * the state when it changes (a search opens the groups it matches); a click still toggles.
 */
export default function Disclosure({ summary, open = false, children }) {
  return (
    <details className="disclosure" open={open}>
      <summary className="disclosure__summary">{summary}</summary>
      <div className="disclosure__content">{children}</div>
    </details>
  );
}

Disclosure.propTypes = {
  summary: PropTypes.node.isRequired,
  open: PropTypes.bool,
  children: PropTypes.node.isRequired,
};
