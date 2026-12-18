import PropTypes from 'prop-types';

import '../css/poster.css';

// `description` is what the poster says, for people who cannot see the image.
function Poster({ description, url, priority = false }) {
  return (
    <div className="poster">
      <img
        className="poster__img"
        src={url}
        alt={description}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
      />
    </div>
  );
}

Poster.propTypes = {
  description: PropTypes.string.isRequired,
  url: PropTypes.string.isRequired,
  // The first slide is visible immediately, so it must not be deferred.
  priority: PropTypes.bool,
};

export default Poster;
