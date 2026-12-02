import { Link, useParams } from 'react-router-dom';

import { VideoPlayer } from '../../components';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import NotFound from '../NotFound/NotFound';

import './css/teacher-page.css';

const SOCIAL_NAMES = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
const SOCIAL_ICONS = { facebook: 'icon-facebook-square', instagram: 'icon-instagram' };

/**
 * One teacher, as a page of their own: photo, what they teach, about, achievements and
 * video. An id the academy does not have shows the site's not-found page.
 */
function TeacherPage() {
  const { teacherId } = useParams();
  const { getGenreById, getTeacherById, getVideosByTeacherId } = useContent();
  const teacher = getTeacherById(teacherId);

  if (!teacher) return <NotFound />;

  const genreNames = (teacher.genreIds ?? [])
    .map((id) => getGenreById(id)?.name)
    .filter(Boolean);
  // Only networks the teacher actually has.
  const socialLinks = Object.entries(teacher.social ?? {})
    .filter(([network, url]) => url && SOCIAL_NAMES[network]);
  const achievements = teacher.achievements ?? [];
  const videos = getVideosByTeacherId(teacher.id);

  return (
    <main className="page teacher-page">
      <Link className="teacher-page__back" to="/teachers">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        Todos los profesores
      </Link>

      <div className="teacher-page__layout">
        <div className="teacher-page__portrait">
          {teacher.image ? (
            <img className="teacher-page__image" src={teacher.image} alt={teacher.name} />
          ) : (
            <span className="teacher-page__initials" aria-hidden="true">{teacher.initials}</span>
          )}
        </div>

        <div className="teacher-page__details">
          <header className="teacher-page__header">
            <h1 className="teacher-page__name">{teacher.name}</h1>
            {teacher.age !== null && teacher.age !== undefined && (
              <p className="teacher-page__age">{`${teacher.age} años`}</p>
            )}
            {socialLinks.length > 0 && (
              <div className="teacher-page__social">
                {socialLinks.map(([network, url]) => (
                  <a
                    key={network}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="teacher-page__social-link"
                  >
                    {SOCIAL_ICONS[network] && <i className={SOCIAL_ICONS[network]} aria-hidden="true" />}
                    {SOCIAL_NAMES[network]}
                  </a>
                ))}
              </div>
            )}
          </header>

          {genreNames.length > 0 && (
            <section className="teacher-page__section" aria-labelledby="teacher-ensena">
              <h2 className="teacher-page__label" id="teacher-ensena">Enseña</h2>
              <ul className="teacher-page__genres">
                {genreNames.map((name) => (
                  <li className="teacher-page__genre" key={name}>{name}</li>
                ))}
              </ul>
            </section>
          )}

          {teacher.bio && (
            <section className="teacher-page__section" aria-labelledby="teacher-sobre">
              <h2 className="teacher-page__label" id="teacher-sobre">Sobre</h2>
              <p className="teacher-page__bio">{teacher.bio}</p>
            </section>
          )}

          {achievements.length > 0 && (
            <section className="teacher-page__section" aria-labelledby="teacher-logros">
              <h2 className="teacher-page__label" id="teacher-logros">Logros</h2>
              <ul className="teacher-page__achievements">
                {achievements.map(({ title, year }) => (
                  <li className="teacher-page__achievement" key={`${title}-${year ?? ''}`}>
                    <span>{title}</span>
                    {year && <span className="teacher-page__year">{year}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {videos.length > 0 && (
            <section className="teacher-page__section" aria-labelledby="teacher-video">
              <h2 className="teacher-page__label" id="teacher-video">Video</h2>
              <div className="teacher-page__videos">
                {videos.map((video) => (
                  <VideoPlayer key={video.id} src={video.src} title={video.title} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

export default TeacherPage;
