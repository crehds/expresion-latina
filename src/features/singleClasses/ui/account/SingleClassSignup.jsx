/**
 * One single-class sign-up of Mis suscripciones (mockups Publico-Cuenta, Publico-Cuenta-Clases). A
 * sign-up that still counts says when its class was cancelled or changed its date.
 */
import PropTypes from 'prop-types';
import { STATE_LABEL, formatSoles } from '../../../subscriptions/ui/subscriptionsCopy';
import { PENDING_NOTE } from '../../../subscriptions/ui/account/accountSubscriptionsCopy';
import {
  CLASS_CANCELLED, NOT_GOING, changeNote, signupLine,
} from '../singleClassCopy';

export default function SingleClassSignup({ signup, state }) {
  const live = ['pending', 'confirmed'];
  const cancelled = live.includes(signup.status) && signup.cancelled;
  const note = cancelled || live.includes(state) ? changeNote(signup) : null;
  let label = STATE_LABEL[state] ?? state;
  if (cancelled) label = CLASS_CANCELLED;
  else if (signup.agreement) label = NOT_GOING;
  const asUsual = !cancelled && !signup.agreement;
  return (
    <li className="account__item">
      <span className="account__item-head">
        <span className="account__name">{signup.name}</span>
        <span className={`account__chip${asUsual ? ` account__chip--${state}` : ''}`}>{label}</span>
      </span>
      <span className="account__line">{signupLine({ ...signup, cancelled })}</span>
      <span className="account__line">{`${signup.teacherName} · ${formatSoles(signup.amount)}`}</span>
      {note && <span className="account__line">{note}</span>}
      {asUsual && state === 'pending' && <span className="account__hint">{PENDING_NOTE}</span>}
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
    status: PropTypes.string.isRequired,
    cancelled: PropTypes.bool,
    agreement: PropTypes.shape({ kind: PropTypes.string }),
  }).isRequired,
  state: PropTypes.string.isRequired,
};
