/**
 * The form of one video: its title, its YouTube link (a file of the site has
 * none to change) and the one place that shows it. A place that no longer exists
 * stays chosen until the admin picks another.
 */
import PropTypes from 'prop-types';

import { youtubeIdOf } from '../../../shared/youtube';
import { useContent } from '../../catalog/composition/ContentProvider';
import SiteItemForm from './SiteItemForm';
import { VIDEOS as copy } from './siteContentCopy';

// The select's value: '' for the whole academy, or the kind of place and its id.
const placeValue = (video) => {
  if (video?.genreId) return `genre:${video.genreId}`;
  return video?.teacherId ? `teacher:${video.teacherId}` : '';
};

const options = (kind, list) => list.map((entry) => (
  <option key={entry.id} value={`${kind}:${entry.id}`}>{entry.name}</option>
));

export default function VideoForm({
  item: video = undefined, position, onSave, onCancel,
}) {
  const { genres, teachers } = useContent();
  const isFile = Boolean(video?.assetKey);

  const read = ({ title, link, place }) => {
    if (!title.trim()) return { problem: copy.TITLE_REQUIRED };
    const youtubeId = isFile ? null : youtubeIdOf(link);
    if (!isFile && !youtubeId) return { problem: copy.LINK_INVALID };
    const [kind, id] = place.split(':');
    return {
      fields: {
        title: title.trim(),
        youtubeId,
        genreId: kind === 'genre' ? id : null,
        teacherId: kind === 'teacher' ? id : null,
      },
    };
  };

  const kindOf = (place) => {
    const [kind, id] = place.split(':');
    if (!kind) return 'academy';
    return (kind === 'genre' ? genres : teachers).some((entry) => entry.id === id) ? kind : 'gone';
  };
  const stored = placeValue(video);

  return (
    <SiteItemForm
      initial={{
        title: video?.title ?? '',
        link: video?.youtubeId ? `https://youtu.be/${video.youtubeId}` : '',
        place: stored,
      }}
      position={position}
      read={read}
      createLabel={video ? undefined : copy.CREATE}
      onSave={onSave}
      onCancel={onCancel}
    >
      {(control, { place }) => (
        <>
          {control('title', { label: copy.TITLE_LABEL, maxLength: 120 })}
          {isFile
            ? <p className="site-content__note">{copy.FILE_NOTE}</p>
            : control('link', { label: copy.LINK_LABEL, hint: copy.LINK_HINT, type: 'url' })}
          {control('place', {
            label: copy.PLACE_LABEL,
            hint: copy.PLACE_HINTS[kindOf(place)],
            as: 'select',
            children: (
              <>
                {kindOf(stored) === 'gone' && (
                  <option value={stored}>
                    {video.genreId ? copy.GENRE_GONE_OPTION : copy.TEACHER_GONE_OPTION}
                  </option>
                )}
                <option value="">{copy.ACADEMY}</option>
                <optgroup label={copy.GENRES}>{options('genre', genres)}</optgroup>
                <optgroup label={copy.TEACHERS}>{options('teacher', teachers)}</optgroup>
              </>
            ),
          })}
        </>
      )}
    </SiteItemForm>
  );
}

VideoForm.propTypes = {
  item: PropTypes.shape({
    title: PropTypes.string.isRequired,
    assetKey: PropTypes.string,
    youtubeId: PropTypes.string,
    genreId: PropTypes.string,
    teacherId: PropTypes.string,
  }),
  position: PropTypes.number.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
