/** "Acuerdos con el arrendatario" in a rental's detail: what was agreed, and one more. */
import PropTypes from 'prop-types';
import { useId } from 'react';

import { Button } from '../../../components';
import { todayInLima } from '../../../shared/limaCalendar';
import * as changes from './rentalChangesCopy';
import { monthLabel, shortDate } from './rentalsAdminCopy';

export default function RentalAgreements({ agreements, onRegister, onRemove }) {
  const titleId = useId();
  return (
    <section className="rental-detail__section" aria-labelledby={titleId}>
      <h3 className="heading-xs" id={titleId}>{changes.AGREEMENTS_TITLE}</h3>
      {agreements.length === 0
        ? <p className="text-md rental-detail__muted">{changes.NO_AGREEMENTS}</p>
        : (
          <ul className="rental-detail__agreements">
            {agreements.map((agreement) => {
              const date = shortDate(todayInLima(new Date(agreement.createdAt)));
              return (
                <li key={agreement.id} className="rental-detail__agreement">
                  <span className="rental-detail__agreement-head">
                    <span className="text-sm rental-detail__muted">
                      {agreement.month ? `${monthLabel(agreement.month)} · ${date}` : date}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={changes.removeLabel(date)}
                      onClick={() => {
                        // eslint-disable-next-line no-alert -- one irreversible delete
                        if (window.confirm(changes.CONFIRM_REMOVE)) onRemove(agreement.id);
                      }}
                    >
                      {changes.REMOVE}
                    </Button>
                  </span>
                  <span>{agreement.text}</span>
                  {agreement.amount && <span className="text-sm">{changes.refundLine(agreement)}</span>}
                </li>
              );
            })}
          </ul>
        )}
      <div><Button size="sm" onClick={onRegister}>{changes.REGISTER}</Button></div>
    </section>
  );
}

RentalAgreements.propTypes = {
  agreements: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    text: PropTypes.string.isRequired,
    createdAt: PropTypes.string.isRequired,
    month: PropTypes.string,
    amount: PropTypes.number,
  })).isRequired,
  onRegister: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};
