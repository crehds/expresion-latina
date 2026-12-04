import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import {
  COPY, cardLabel, formatSoles, placesLeftText, shortDay,
} from '../../../features/singleClasses/ui/public/singleClassCopy';

import '../css/single-class-card.css';

/**
 * The academy's single class on its day (odd/tasks/business-model-d5-single-classes S2), drawn
 * apart from the weekly classes as the mockup shows: tag, date and hours, name, teacher and genre,
 * price and places left, and the link to its page, where the visitor signs up.
 */
function SingleClassCard({ offer, teacherName = null, genreName = null }) {
  const who = [teacherName, genreName].filter(Boolean).join(' · ');
  return (
    <Link
      className="single-class-card"
      to={`/single-classes/${offer.id}`}
      state={{ back: { to: '/schedules', label: COPY.back } }}
      aria-label={cardLabel(offer)}
    >
      <span className="single-class-card__tag">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z" />
          <path d="M13 6v12" strokeDasharray="2 2" />
        </svg>
        {COPY.tag}
      </span>
      <span className="single-class-card__when">{`${shortDay(offer.date)} · ${offer.start} – ${offer.end}`}</span>
      <span className="single-class-card__name">{offer.name}</span>
      {who && <span className="single-class-card__who">{who}</span>}
      <span className="single-class-card__price">{`${formatSoles(offer.price)} · ${placesLeftText(offer.placesLeft)}`}</span>
      <span className="single-class-card__cta">{COPY.schedule.link}</span>
    </Link>
  );
}

SingleClassCard.propTypes = {
  offer: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    date: PropTypes.string.isRequired,
    start: PropTypes.string.isRequired,
    end: PropTypes.string.isRequired,
    price: PropTypes.number.isRequired,
    placesLeft: PropTypes.number.isRequired,
  }).isRequired,
  teacherName: PropTypes.string,
  genreName: PropTypes.string,
};

export default SingleClassCard;
