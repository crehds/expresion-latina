/** The summary card of a teacher's page (S15): photo or initials, the saved profile at a glance. */
import PropTypes from 'prop-types';

import { teacherPhoto } from '../../../data/assets';
import { ageFrom } from '../../../data/content';
import {
  AGE_LABEL, COURSES_COUNT, GENRES_LABEL, LINKED_ACCOUNT, NO_ACCOUNT, NO_GENRES,
  SHORT_NAME_LABEL, YES,
} from './teachersAdminCopy';

import './css/teacher-detail.css';

const initials = (name) => name
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((word) => word[0].toUpperCase())
  .join('');

export default function TeacherDetailCard({
  teacher, genreNames, courseCount, linked,
}) {
  const age = ageFrom(teacher.birth_date);
  const photo = teacherPhoto(teacher.photo_path, teacher.image_key);
  return (
    <aside className="teacher-detail__card" aria-label={teacher.name}>
      {photo
        ? <img className="teacher-detail__avatar" src={photo} alt="" />
        : <span className="teacher-detail__avatar" aria-hidden="true">{initials(teacher.name)}</span>}
      <p className="heading-sm teacher-detail__card-name">{teacher.name}</p>
      <dl className="teacher-detail__facts">
        <dt>{SHORT_NAME_LABEL}</dt>
        <dd>{teacher.short_name}</dd>
        {age !== null && (
          <>
            <dt>{AGE_LABEL}</dt>
            <dd>{age}</dd>
          </>
        )}
        <dt>{COURSES_COUNT}</dt>
        <dd>{courseCount}</dd>
        <dt>{LINKED_ACCOUNT}</dt>
        <dd>{linked ? YES : NO_ACCOUNT}</dd>
      </dl>
      <div>
        <p className="teacher-detail__card-label">{GENRES_LABEL}</p>
        {genreNames.length === 0 ? <p className="text-md">{NO_GENRES}</p> : (
          <ul className="teacher-detail__chips">
            {genreNames.map((name) => <li className="teacher-detail__chip" key={name}>{name}</li>)}
          </ul>
        )}
      </div>
    </aside>
  );
}

TeacherDetailCard.propTypes = {
  teacher: PropTypes.shape({
    name: PropTypes.string.isRequired,
    short_name: PropTypes.string.isRequired,
    birth_date: PropTypes.string,
    photo_path: PropTypes.string,
    image_key: PropTypes.string,
  }).isRequired,
  genreNames: PropTypes.arrayOf(PropTypes.string).isRequired,
  courseCount: PropTypes.number.isRequired,
  linked: PropTypes.bool.isRequired,
};
