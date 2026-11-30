import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import './css/overview-tiles.css';

/**
 * The overview of a grouped list (odd/tasks/admin-polish S11): one compact tile per
 * group with its `title` and its numbers (`detail`), nothing to expand; each tile is
 * a link (`to`) to that group's focused view. `label` names the list, e.g. "Días".
 */
export default function OverviewTiles({ label, tiles }) {
  return (
    <ul className="overview-tiles" aria-label={label}>
      {tiles.map(({
        key, title, detail, to,
      }) => (
        <li className="overview-tiles__item" key={key}>
          <Link className="overview-tiles__tile" to={to}>
            <span className="overview-tiles__title">{title}</span>
            {' '}
            <span className="overview-tiles__detail">{detail}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

OverviewTiles.propTypes = {
  label: PropTypes.string.isRequired,
  tiles: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    title: PropTypes.string.isRequired,
    detail: PropTypes.string.isRequired,
    to: PropTypes.string.isRequired,
  })).isRequired,
};
