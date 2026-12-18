import PropTypes from 'prop-types';

import '../css/poster.css';

// `description` is what the poster says, for people who cannot see the image;
// one the admin left without it is at least named as a poster.
function Poster({ description = null, url, priority = false }) {
  return (
    <div className="poster">
      <img
        className="poster__img"
        src={url}
        alt={description ?? 'Afiche de la academia'}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
      />
    </div>
  );
}

Poster.propTypes = {
  description: PropTypes.string,
  url: PropTypes.string.isRequired,
  // The first slide is visible immediately, so it must not be deferred.
  priority: PropTypes.bool,
};

export default Poster;
