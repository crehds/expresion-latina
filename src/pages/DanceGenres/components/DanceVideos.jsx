import PropTypes from 'prop-types';
import { Link, useLocation } from 'react-router-dom';

import { Page, VideoCard } from '../../../components';
import { useContent } from '../../../features/catalog/composition/ContentProvider';
import withRouter from '../../../hocs/withRouter';
import { teacherProfileLink } from '../../Teachers/components/TeacherProfileOverlay';

import '../css/dance-videos.css';
import GenreCourses from './GenreCourses';

/**
 * One dance style: what it looks like, and who teaches it.
 *
 * The teachers come first, and open their profile over this page rather than
 * leaving it, so choosing a style and choosing a teacher are the same journey.
 * The videos are the preview: the academy's own footage of the class.
 */
function DanceVideos(props) {
  const { params } = props;
  const { pathname } = useLocation();
  const { genreSlug } = params;
  const {
    getAcademyVideos, getActiveTeachersByGenreId, getGenreBySlug, getVideosByGenreId,
  } = useContent();

  const genre = getGenreBySlug(genreSlug);
  const videos = genre ? getVideosByGenreId(genre.id) : [];
  const teachers = genre ? getActiveTeachersByGenreId(genre.id) : [];
  // Shown in place of this style's own footage, which most styles lack.
  const academyVideos = genre && videos.length === 0 ? getAcademyVideos() : [];

  // A link, not navigate(-1): a visitor who arrived by a shared link has no
  // previous entry on this site to go back to.
  const back = (
    <Link className="dance-videos__back" to="/dances">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 18l-6-6 6-6" />
      </svg>
      Todas las clases
    </Link>
  );

  const teacherLink = teacherProfileLink(pathname);

  return (
    <Page
      title={genre ? genre.name : 'Género no encontrado'}
      lead={genre?.description}
      action={back}
      className="dance-videos"
    >
      {teachers.length > 0 && (
        <section className="dance-videos__teachers">
          <h2 className="dance-videos__subheading">Quién la dicta</h2>
          <ul className="dance-videos__teacher-list">
            {teachers.map((teacher) => (
              <li key={teacher.id}>
                <Link
                  className="dance-videos__teacher"
                  to={teacherLink(teacher).to}
                  state={teacherLink(teacher).state}
                >
                  {teacher.image ? (
                    <img
                      className="dance-videos__teacher-image"
                      src={teacher.image}
                      alt=""
                    />
                  ) : (
                    <span className="dance-videos__teacher-initials" aria-hidden="true">
                      {teacher.initials}
                    </span>
                  )}
                  <span className="dance-videos__teacher-name">{teacher.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {genre && <GenreCourses genreId={genre.id} />}

      {videos.length > 0 && (
        <ul className="dance-videos__container">
          {videos.map((video) => (
            <li key={video.id}>
              <VideoCard src={video.src} title={video.title} />
            </li>
          ))}
        </ul>
      )}

      {genre && videos.length === 0 && (
        /*
         * Most genres reach this, so it is a state the page is in rather than
         * an error it is reporting. It says what is missing and offers the
         * thing the visitor came for anyway: when the class runs.
         */
        <div className="dance-videos__empty">
          <p className="dance-videos__empty-title">
            Todavía no hay videos de
            {' '}
            {genre.name}
            .
          </p>
          <Link className="dance-videos__empty-link" to="/schedules">
            Ver cuándo se dicta
          </Link>
        </div>
      )}

      {academyVideos.length > 0 && (
        /*
         * The academy's own reel, under its own heading. Naming it keeps the
         * page honest: these are the school's videos, not footage of this
         * style, and calling them the latter would be the page inventing
         * content it does not have.
         */
        <section className="dance-videos__academy">
          <h2 className="dance-videos__subheading">
            Videos de la academia
          </h2>
          <ul className="dance-videos__container">
            {academyVideos.map((video) => (
              <li key={video.id}>
                <VideoCard src={video.src} title={video.title} />
              </li>
            ))}
          </ul>
        </section>
      )}

    </Page>
  );
}

DanceVideos.propTypes = {
  params: PropTypes.instanceOf(Object).isRequired,
};

export default withRouter(DanceVideos);
