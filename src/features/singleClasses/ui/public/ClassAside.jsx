/** The class card beside the form: tag, genre, name, teacher, day, hours, price and places left. */
import PropTypes from 'prop-types';

import {
  COPY, hours, longDay, placesLeftText, formatSoles,
} from './singleClassCopy';

import './css/single-class.css';

export default function ClassAside({ offer, genreName = null, teacherName = null }) {
  const rows = [
    ...(teacherName ? [[COPY.card.teacher, teacherName]] : []),
    [COPY.card.day, longDay(offer.date)],
    [COPY.card.time, hours(offer)],
    [COPY.card.price, formatSoles(offer.price)],
    [COPY.card.places, placesLeftText(offer.placesLeft)],
  ];
  return (
    <aside className="single-class__aside" aria-label={COPY.asideLabel}>
      <p className="single-class__tags">
        <span className="single-class__tag">
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z" />
            <path d="M13 6v12" strokeDasharray="2 2" />
          </svg>
          {COPY.tag}
        </span>
        {genreName && <span className="single-class__genre">{genreName}</span>}
      </p>
      <h2 className="single-class__aside-title">{offer.name}</h2>
      <dl className="single-class__facts">
        {rows.map(([label, value]) => (
          <div key={label} className="single-class__fact">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

ClassAside.propTypes = {
  offer: PropTypes.shape({
    name: PropTypes.string.isRequired,
    date: PropTypes.string.isRequired,
    start: PropTypes.string.isRequired,
    end: PropTypes.string.isRequired,
    price: PropTypes.number.isRequired,
    placesLeft: PropTypes.number.isRequired,
  }).isRequired,
  genreName: PropTypes.string,
  teacherName: PropTypes.string,
};
