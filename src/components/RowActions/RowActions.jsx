import PropTypes from 'prop-types';

import './css/row-actions.css';

/**
 * The small buttons of one table row or list item, grouped and spaced the same
 * everywhere. Name each button after its row (aria-label), as the group has no name.
 */
export default function RowActions({ children }) {
  return <div className="row-actions" role="group">{children}</div>;
}

RowActions.propTypes = { children: PropTypes.node.isRequired };
