import { Children } from 'react';
import PropTypes from 'prop-types';

import RowActions from '../RowActions/RowActions';

import './css/item-list.css';

/**
 * The list of an admin screen whose rows are things to look at rather than
 * columns to compare: posters, videos, reviews. One box with a row for each on a
 * wide screen, a card for each on a phone.
 */
export default function ItemList({ label, emptyMessage, children }) {
  return (
    <ul className="item-list" aria-label={label}>
      {Children.count(children) === 0 && <li className="item-list__empty">{emptyMessage}</li>}
      {children}
    </ul>
  );
}

ItemList.propTypes = {
  label: PropTypes.string.isRequired,
  emptyMessage: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};

/**
 * One row; its children are the buttons. `muted` is for what the site no longer
 * shows, `warning` for a row whose `meta` says something is wrong.
 */
export function ItemListRow({
  media = undefined, title, body = undefined, meta = undefined, status = undefined,
  muted = false, warning = false, children,
}) {
  const classes = [
    'item-list__row', !media && 'item-list__row--plain', muted && 'item-list__row--muted', warning && 'item-list__row--warning',
  ].filter(Boolean).join(' ');
  return (
    <li className={classes}>
      {media && <div className="item-list__media">{media}</div>}
      <div className="item-list__text">
        <span className="item-list__title">{title}</span>
        {body && <span className="item-list__body">{body}</span>}
        {meta && <span className="item-list__meta">{meta}</span>}
      </div>
      {status && <span className={`item-list__status item-list__status--${status.tone}`}>{status.label}</span>}
      <RowActions>{children}</RowActions>
    </li>
  );
}

ItemListRow.propTypes = {
  media: PropTypes.node,
  title: PropTypes.string.isRequired,
  body: PropTypes.string,
  meta: PropTypes.string,
  status: PropTypes.shape({
    label: PropTypes.string.isRequired,
    tone: PropTypes.oneOf(['accent', 'outline', 'neutral']).isRequired,
  }),
  muted: PropTypes.bool,
  warning: PropTypes.bool,
  children: PropTypes.node.isRequired,
};
