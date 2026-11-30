import PropTypes from 'prop-types';

import './css/disclosure.css';

/**
 * A collapsible group on the native <details>: closed it shows only its one-line
 * `summary` (text or a few inline elements), and its content when opened.
 */
export default function Disclosure({ summary, children }) {
  return (
    <details className="disclosure">
      <summary className="disclosure__summary">{summary}</summary>
      <div className="disclosure__content">{children}</div>
    </details>
  );
}

Disclosure.propTypes = {
  summary: PropTypes.node.isRequired,
  children: PropTypes.node.isRequired,
};
