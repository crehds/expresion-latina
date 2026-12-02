import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import usePublicOffers from '../../../features/subscriptions/ui/public/usePublicOffers';

import '../css/genre-courses.css';

/**
 * The courses of a style a visitor can enroll in now, each with its "Inscribirme" (S7). It shows
 * the cycle the web offers (a started cycle is not offered), and nothing at all when the style
 * has none or the read fails: the page keeps doing what it did without it.
 */
function GenreCourses({ genreId }) {
  const { status, offers } = usePublicOffers();
  const courses = status === 'ready' ? offers.courses.filter((c) => c.genreId === genreId) : [];
  if (courses.length === 0) return null;

  return (
    <section className="genre-courses" aria-labelledby="genre-courses-title">
      <h2 id="genre-courses-title" className="heading-xs dance-videos__subheading">
        Cursos para inscribirte
      </h2>
      <ul className="genre-courses__list">
        {courses.map((course) => (
          <li key={course.id} className="genre-courses__item">
            <span className="genre-courses__text">
              <span className="text-md genre-courses__name">{course.name}</span>
              <span className="text-sm genre-courses__meta">
                {`${course.when} · Ciclo de ${course.cycleLabel}`}
              </span>
            </span>
            <Link
              className="text-md genre-courses__enroll"
              to={`/enroll?course=${course.id}`}
              aria-label={`Inscribirme en ${course.name}`}
            >
              Inscribirme
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

GenreCourses.propTypes = { genreId: PropTypes.string.isRequired };

export default GenreCourses;
