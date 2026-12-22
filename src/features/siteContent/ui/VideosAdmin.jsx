/**
 * Videos (odd/tasks/site-content-db S5): the videos of the genres, the teachers
 * and the whole academy. New ones come from YouTube; the ones that are files of
 * the site keep their file. A video whose genre or teacher is gone shows nowhere,
 * and its row says so.
 */
import { useContent } from '../../catalog/composition/ContentProvider';
import useSiteContentAdmin from '../composition/useSiteContentAdmin';
import SiteItemsAdmin from './SiteItemsAdmin';
import VideoForm from './VideoForm';
import { POSITION_LABEL, VIDEOS as copy } from './siteContentCopy';

const nameIn = (list, id) => list.find((entry) => entry.id === id)?.name;

const picture = (
  <span className="site-content__video" aria-hidden="true">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 5l11 7-11 7z" /></svg>
  </span>
);

export default function VideosAdmin() {
  const admin = useSiteContentAdmin();
  const { videos, genres, teachers } = useContent();
  if (!admin) return null;

  const placeOf = (video) => {
    if (video.genreId) {
      const name = nameIn(genres, video.genreId);
      return name ? { text: copy.genre(name) } : { text: copy.GENRE_GONE, gone: true };
    }
    if (video.teacherId) {
      const name = nameIn(teachers, video.teacherId);
      return name ? { text: copy.teacher(name) } : { text: copy.TEACHER_GONE, gone: true };
    }
    return { text: copy.ACADEMY };
  };

  const rowOf = (video) => {
    const place = placeOf(video);
    return {
      media: picture,
      title: video.title,
      meta: `${place.text} · ${POSITION_LABEL} ${video.position}`,
      warning: Boolean(place.gone),
      status: video.youtubeId
        ? { label: copy.SOURCES.youtube, tone: 'accent' }
        : { label: copy.SOURCES.file, tone: 'neutral' },
    };
  };

  return (
    <SiteItemsAdmin
      copy={copy}
      items={videos}
      admin={admin.videos}
      rowOf={rowOf}
      Form={VideoForm}
    />
  );
}
