import PropTypes from 'prop-types';

import '../css/session-card.css';

// Shown when the academy agreed to publish what happens in the space.
const GUEST_TEACHER = 'Profesor invitado';
// Shown when it did not: the visitor learns only that the room is taken.
const RENTED_SPACE = 'Espacio alquilado';

/**
 * A space rented to someone else (odd/tasks/business-model-d2-rentals S9), laid out
 * like a class so it reads the same to a screen reader: the time, then a level 3
 * heading. It has no link, no teacher and no action, and shows nothing of who rents.
 */
function RentalBlockCard({ block }) {
  const { start, end, title } = block;

  return (
    <article className="session-card session-card--rented">
      <p className="text-md session-card__time">
        <time dateTime={start}>{start}</time>
        {' – '}
        <time dateTime={end}>{end}</time>
      </p>

      <h3 className="heading-xs session-card__genre">{title ?? RENTED_SPACE}</h3>

      {title && <p className="text-sm session-card__guest">{GUEST_TEACHER}</p>}
    </article>
  );
}

RentalBlockCard.propTypes = {
  block: PropTypes.shape({
    start: PropTypes.string.isRequired,
    end: PropTypes.string.isRequired,
    title: PropTypes.string,
  }).isRequired,
};

export default RentalBlockCard;
