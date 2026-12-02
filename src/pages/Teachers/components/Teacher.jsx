import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { useContent } from '../../../features/catalog/composition/ContentProvider';

import '../css/teacher.css';

/**
 * One teacher on the list: a link to the teacher's own page, with the genres they teach.
 * A phone reads it as a row and a wide screen as a tile (see teacher.css).
 */
function Teacher({ teacher }) {
  const { getGenreById } = useContent();
  const genres = (teacher.genreIds ?? [])
    .map((id) => getGenreById(id)?.name)
    .filter(Boolean)
    .join(', ');

  return (
    <Link className="teacher" to={`/teachers/${encodeURIComponent(teacher.id)}`}>
      {teacher.image ? (
        <img className="teacher__tile teacher__image" src={teacher.image} alt="" />
      ) : (
        // Teaching here does not require the academy to have a photo on file.
        <span className="teacher__tile" aria-hidden="true">{teacher.initials}</span>
      )}
      <span className="teacher__text">
        <span className="teacher__name">{teacher.name}</span>
        {genres && <span className="teacher__genres">{genres}</span>}
      </span>
      <svg className="teacher__chevron" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
    </Link>
  );
}

Teacher.propTypes = {
  teacher: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    image: PropTypes.string,
    initials: PropTypes.string,
    genreIds: PropTypes.arrayOf(PropTypes.string),
  }).isRequired,
};

export default Teacher;
