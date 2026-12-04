/** One single-class sign-up of Mis suscripciones (mockup Publico-Cuenta). */
import PropTypes from 'prop-types';
import { STATE_LABEL, formatSoles } from '../../../subscriptions/ui/subscriptionsCopy';
import { PENDING_NOTE } from '../../../subscriptions/ui/account/accountSubscriptionsCopy';
import { signupLine } from '../singleClassCopy';

export default function SingleClassSignup({ signup, state }) {
  return (
    <li className="account__item">
      <span className="account__item-head">
        <span className="account__name">{signup.name}</span>
        <span className={`account__chip account__chip--${state}`}>{STATE_LABEL[state] ?? state}</span>
      </span>
      <span className="account__line">{signupLine(signup)}</span>
      <span className="account__line">{`${signup.teacherName} · ${formatSoles(signup.amount)}`}</span>
      {state === 'pending' && <span className="account__hint">{PENDING_NOTE}</span>}
    </li>
  );
}

SingleClassSignup.propTypes = {
  signup: PropTypes.shape({
    name: PropTypes.string.isRequired,
    day: PropTypes.string.isRequired,
    startsAt: PropTypes.string.isRequired,
    endsAt: PropTypes.string.isRequired,
    teacherName: PropTypes.string.isRequired,
    amount: PropTypes.number.isRequired,
  }).isRequired,
  state: PropTypes.string.isRequired,
};
