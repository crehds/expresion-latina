import PropTypes from 'prop-types';

import { YOUTUBE_EMBED } from '../../shared/youtube';

import './css/video-player.css';

/**
 * A 16:9 video in a fluid container: a file of the site, or a YouTube frame.
 *
 * This started life inside the genre pages. It moved here when a teacher's
 * profile needed the same thing: a player is not specific to what is being
 * danced in it.
 */
function VideoPlayer({ src, title = '' }) {
  return (
    <div className="video-player">
      {src?.startsWith(YOUTUBE_EMBED) ? (
        <iframe
          src={src}
          title={title}
          loading="lazy"
          allowFullScreen
          // YouTube plays only for a page that says where it is.
          referrerPolicy="strict-origin-when-cross-origin"
          className="video-player__video"
        />
      ) : (
        <video
          src={src}
          title={title}
          controls
          preload="metadata"
          className="video-player__video"
        >
          <track default kind="captions" srcLang="es" />
        </video>
      )}
    </div>
  );
}

VideoPlayer.propTypes = {
  src: PropTypes.string.isRequired,
  title: PropTypes.string,
};

export default VideoPlayer;
