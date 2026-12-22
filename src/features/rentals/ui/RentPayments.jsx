/**
 * The payments of one rent (S3, A5), for a rental or for a month of a rented
 * course: what is owed, what was paid, what is missing, the payments, and a form
 * to record one, with the bar that submits it. `rentCents` is null when no rate covers the rent.
 * A repeating rental also gets `months` (`{ value, label }`), the chosen `month` ('YYYY-MM'),
 * `dateCount` (its dates that month) and `onMonth(month)`. `onAdd(fields)` and `onRemove(id)`
 * resolve to results; the parent reloads the payments.
 */
import PropTypes from 'prop-types';

import { PaymentForm, PaymentList, SegmentedControl } from '../../../components';
import paymentStatus from '../domain/payments';
import { toCents } from '../domain/rent';
import * as changes from './rentalChangesCopy';
import * as copy from './rentalsAdminCopy';
import useWide from './useWide';

import './css/rentals-admin.css';

export const money = (cents) => (cents === null ? copy.NO_PRICE : copy.formatPrice(cents / 100));

export default function RentPayments({
  rentCents = undefined,
  payments,
  today,
  months = undefined,
  month = undefined,
  dateCount = undefined,
  onMonth = undefined,
  onAdd,
  onRemove,
  onClose,
  refunds = [],
}) {
  const {
    paidCents, remainingCents, extraCents, status,
  } = paymentStatus({ rentCents, payments });
  const wide = useWide();
  const stateWord = {
    paid: copy.PAID, overpaid: copy.overpaid(money(extraCents)), pending: copy.PENDING,
  }[status];
  const caption = [
    dateCount !== undefined && copy.monthDates(dateCount, month),
    rentCents !== null && copy.paidWords(paidCents, rentCents),
  ].filter(Boolean).join(' · ');
  // Alone, the paid words start the sentence: "Todavía no pagaste".
  const sentence = caption.charAt(0).toUpperCase() + caption.slice(1);

  return (
    <div className="rent-payments">
      {months && (
        <div className="rent-payments__months">
          <SegmentedControl
            legend={copy.MONTH_LEGEND}
            options={months}
            value={month}
            onChange={onMonth}
          />
        </div>
      )}
      <section className="payments__section">
        <div className="rent-payments__head">
          <h3 className="payments__title">{copy.HOW_MUCH_MISSING}</h3>
          <span className={`rent-payments__pill rent-payments__pill--${status}`}>{stateWord}</span>
        </div>
        <dl className="rent-payments__tiles">
          <div className="rent-payments__tile">
            <dt>{copy.SUMMARY_RENT}</dt>
            <dd>{money(rentCents)}</dd>
          </div>
          <div className="rent-payments__tile">
            <dt>{copy.SUMMARY_PAID}</dt>
            <dd>{money(paidCents)}</dd>
          </div>
          {remainingCents !== null && (
            <div className={remainingCents > 0 ? 'rent-payments__tile rent-payments__tile--missing' : 'rent-payments__tile'}>
              <dt>{copy.SUMMARY_MISSING}</dt>
              <dd>{money(remainingCents)}</dd>
            </div>
          )}
        </dl>
        {rentCents !== null && (
          <div
            className="rent-payments__bar"
            role="img"
            aria-label={copy.paidBar(money(paidCents), money(rentCents))}
          >
            <div className="rent-payments__fill" style={{ width: `${rentCents ? Math.min(100, (paidCents * 100) / rentCents) : 100}%` }} />
          </div>
        )}
        {caption && <p className="payments__muted">{sentence}</p>}
      </section>
      <PaymentList
        title={copy.PAYMENTS_CAPTION}
        payments={payments}
        paidCents={paidCents}
        wide={wide}
        copy={copy}
        onRemove={onRemove}
      />
      {refunds.length > 0 && (
        <section className="payments__section">
          <h3 className="payments__title">{changes.REFUNDS_TITLE}</h3>
          {refunds.map((refund) => (
            <p key={refund.id} className="payments__muted">{changes.refundLine(refund)}</p>
          ))}
        </section>
      )}
      {/* A new form after each payment or month, so the amount offered is the new balance. */}
      <PaymentForm
        key={`${month}|${payments.length}`}
        title={copy.REGISTER_PAYMENT}
        copy={copy}
        today={today}
        startingAmount={remainingCents ? (remainingCents / 100).toFixed(2) : ''}
        help={(amount) => (
          remainingCents > 0 && toCents(amount) === remainingCents && copy.AMOUNT_HINT
        )}
        willBe={(amount) => Number(amount) > 0
          && copy.willBePaid(money(paidCents + toCents(amount)))}
        onAdd={onAdd}
        onClose={onClose}
      />
    </div>
  );
}

RentPayments.propTypes = {
  rentCents: PropTypes.number,
  payments: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    amount: PropTypes.number,
    method: PropTypes.string,
    paidOn: PropTypes.string,
    note: PropTypes.string,
  })).isRequired,
  today: PropTypes.string.isRequired,
  months: PropTypes.arrayOf(PropTypes.shape({
    value: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
  })),
  month: PropTypes.string,
  dateCount: PropTypes.number,
  /** Agreements of this rent with a refund; they do not change what is missing. */
  refunds: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })),
  onMonth: PropTypes.func,
  onAdd: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
