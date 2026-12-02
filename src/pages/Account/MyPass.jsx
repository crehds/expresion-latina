/**
 * Pase libre of Mi cuenta (S10): the member's own paid periods of delivery 1, read the way the
 * membership feature reads them for a member (the database shows a member only their own). The
 * status is worked out here from the periods and today in Lima, as for the directory.
 */
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { paidUntil, isActiveOn } from '../../features/membership/domain/rules';
import useMembership from '../../features/membership/composition/useMembership';
import {
  ACTIVE, INACTIVE, NO_PERIODS, paymentLine, periodRangeText,
} from '../../features/membership/ui/membershipCopy';
import { todayInLima } from '../../shared/limaCalendar';

const DAY = 86400000;
const utc = (isoDate) => Date.parse(`${isoDate}T00:00:00Z`);
// Both ends of a period count.
const daysText = ({ startsOn, endsOn }) => {
  const days = Math.round((utc(endsOn) - utc(startsOn)) / DAY) + 1;
  return Number.isFinite(days) ? `${days} ${days === 1 ? 'día' : 'días'}` : null;
};
const periodState = ({ startsOn, endsOn }, today) => {
  if (endsOn < today) return 'Vencido';
  return startsOn > today ? 'Por comenzar' : 'Vigente';
};

export default function MyPass({ userId }) {
  const membership = useMembership();
  const [periods, setPeriods] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    membership?.listPeriods(userId).then((result) => {
      if (current) {
        setFailed(!result.ok);
        setPeriods(result.ok ? result.data : []);
      }
    });
    return () => { current = false; };
  }, [membership, userId]);

  if (!membership) {
    return null;
  }

  const today = todayInLima(new Date());
  const active = periods ? isActiveOn(periods, today) : false;

  return (
    <section className="account__card account__section" aria-labelledby="account-pass-title">
      <h2 className="heading-sm account__heading" id="account-pass-title">Pase libre</h2>
      {failed && (
        <p className="account__message" role="alert">No pudimos cargar tu pase libre. Inténtalo de nuevo.</p>
      )}
      {periods && !failed && (
        <>
          <p className="account__status">
            <span className="account__chip">{active ? ACTIVE : INACTIVE}</span>
            <span className="account__name">
              {paymentLine({ isActive: active, paidUntil: paidUntil(periods) })}
            </span>
          </p>
          {periods.length === 0 ? (
            <p className="account__line">{NO_PERIODS}</p>
          ) : (
            <ul className="account__list account__list--plain">
              {periods.map((p) => (
                <li key={p.id} className="account__row-item account__row-item--ruled">
                  <span className="account__chip">{periodState(p, today)}</span>
                  <span className="account__what">{periodRangeText(p.startsOn, p.endsOn)}</span>
                  <span className="account__days">{daysText(p)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

MyPass.propTypes = { userId: PropTypes.string.isRequired };
