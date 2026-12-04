import PropTypes from 'prop-types';

import './css/toolbar.css';

export default function Toolbar({
  title,
  headingId = undefined,
  description = undefined,
  actions = undefined,
}) {
  return (
    <div className="toolbar">
      <div className="toolbar__text">
        <h2 className="heading-sm toolbar__title" id={headingId}>{title}</h2>
        {description && <p className="text-md toolbar__description">{description}</p>}
      </div>
      {actions && <div className="toolbar__actions">{actions}</div>}
    </div>
  );
}

Toolbar.propTypes = {
  title: PropTypes.string.isRequired,
  headingId: PropTypes.string,
  description: PropTypes.string,
  actions: PropTypes.node,
};
