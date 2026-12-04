/**
 * The "Posible duplicado" chip of a guest whose email or phone another person already has, with
 * the link to the page that joins them (S3, S11). `state` is the router state of the link, so the
 * merge page's back link returns to where the admin came from.
 */
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { POSSIBLE_DUPLICATE, REVIEW, reviewLabel } from './admin/peopleAdminCopy';

import './css/possible-duplicate.css';

export default function PossibleDuplicate({ personId, personName, state = undefined }) {
  return (
    <span className="possible-duplicate">
      <span className="possible-duplicate__chip">{POSSIBLE_DUPLICATE}</span>
      <Link
        className="possible-duplicate__review"
        to={`/admin/people/${personId}/merge`}
        state={state}
        aria-label={reviewLabel(personName)}
      >
        {REVIEW}
      </Link>
    </span>
  );
}

PossibleDuplicate.propTypes = {
  personId: PropTypes.string.isRequired,
  personName: PropTypes.string.isRequired,
  state: PropTypes.shape({}),
};
