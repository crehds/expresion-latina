import PropTypes from 'prop-types';

import { COPY } from '../../../features/singleClasses/ui/public/singleClassCopy';
import SingleClassCard from './SingleClassCard';

import '../css/upcoming-single-classes.css';

// The notice links down to the list's heading.
const TITLE_ID = 'proximas-clases-sueltas';

const offersType = PropTypes.arrayOf(PropTypes.shape({
  id: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  date: PropTypes.string.isRequired,
}));

/**
 * Above the week: how many single classes come after it and which is next, linking down to
 * them, so nobody misses them for not scrolling (odd/tasks/upcoming-single-classes S4).
 */
export function UpcomingNotice({ offers }) {
  if (offers.length === 0) return null;
  return (
    <a className="upcoming-notice" href={`#${TITLE_ID}`}>
      <svg className="upcoming-notice__icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3z" />
        <path d="M13 6v12" strokeDasharray="2 2" />
      </svg>
      <span className="upcoming-notice__text">
        <span className="upcoming-notice__title">{COPY.schedule.noticeTitle(offers.length)}</span>
        <span className="upcoming-notice__next">{COPY.schedule.noticeNext(offers[0], offers.length)}</span>
      </span>
      <span className="upcoming-notice__link">
        {COPY.schedule.noticeLink}
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5v14" />
          <path d="m19 12-7 7-7-7" />
        </svg>
      </span>
    </a>
  );
}

UpcomingNotice.propTypes = { offers: offersType.isRequired };

/** Below the week: the single classes after it, earliest first, each with its card (S1, S3). */
function UpcomingSingleClasses({ offers, singleClassNames }) {
  if (offers.length === 0) return null;
  return (
    <section className="upcoming-single-classes" aria-labelledby={TITLE_ID}>
      <div className="upcoming-single-classes__header">
        <h2 id={TITLE_ID} className="upcoming-single-classes__title">{COPY.schedule.upcomingTitle}</h2>
        <p className="upcoming-single-classes__lead">{COPY.schedule.upcomingLead}</p>
      </div>
      <ol className="upcoming-single-classes__list">
        {offers.map((offer) => {
          const { teacherName, genreName } = singleClassNames(offer);
          return (
            <li key={offer.id}>
              <SingleClassCard offer={offer} teacherName={teacherName} genreName={genreName} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

UpcomingSingleClasses.propTypes = {
  offers: offersType.isRequired,
  singleClassNames: PropTypes.func.isRequired,
};

export default UpcomingSingleClasses;
