/**
 * The payments of one rent (S3, A5), for a rental or for a month of a rented
 * course: what is owed, what was paid, what is missing, the payments, and a form
 * to record one, with the bar that submits it. `rentCents` is null when no rate covers the rent.
 * A repeating rental also gets `months` (`{ value, label }`), the chosen `month` ('YYYY-MM'),
 * `dateCount` (its dates that month) and `onMonth(month)`. `onAdd(fields)` and `onRemove(id)`
 * resolve to results; the parent reloads the payments.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';

import {
  Button, DataTable, Field, SegmentedControl, SlideOverActions,
} from '../../../components';
import { isIsoDate } from '../../../shared/limaCalendar';
import paymentStatus from '../domain/payments';
import { toCents } from '../domain/rent';
import * as copy from './rentalsAdminCopy';
import useWide from './useWide';

import './css/rentals-admin.css';

const METHODS = Object.keys(copy.METHOD_NAMES);

export const money = (cents) => (cents === null ? copy.NO_PRICE : copy.formatPrice(cents / 100));

function AddPayment({
  remainingCents = undefined, paidCents, today, onAdd, onClose,
}) {
  const formId = useId();
  const helpId = useId();
  const [values, setValues] = useState(() => ({
    amount: remainingCents ? (remainingCents / 100).toFixed(2) : '',
    method: 'cash',
    paidOn: today,
    note: '',
  }));
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const submit = async (event) => {
    event.preventDefault();
    const amount = Number(values.amount);
    let problem = null;
    if (!values.amount.trim() || !(amount > 0)) problem = copy.AMOUNT_INVALID;
    else if (!isIsoDate(values.paidOn)) problem = copy.PAID_ON_INVALID;
    setMessage(problem);
    if (problem) return;
    setSaving(true);
    const result = await onAdd({
      amount, method: values.method, paidOn: values.paidOn, note: values.note.trim() || null,
    });
    setSaving(false);
    if (!result.ok) setMessage(copy.errorMessage(result.code, copy.PAYMENT_ERRORS));
  };

  const showHelp = remainingCents > 0 && toCents(values.amount) === remainingCents;

  return (
    <>
      <section className="rent-payments__section">
        <h3 className="rent-payments__title">{copy.REGISTER_PAYMENT}</h3>
        <form id={formId} className="rentals-form rent-payments__fields" noValidate onSubmit={submit}>
          {message && <p className="text-md rent-payments__message" role="alert">{message}</p>}
          <Field label={copy.AMOUNT_LABEL}>
            {({ id, describedBy }) => (
              <>
                <input className="field__control" id={id} aria-describedby={[describedBy, showHelp && helpId].filter(Boolean).join(' ') || undefined} inputMode="decimal" value={values.amount} onChange={setField('amount')} />
                {showHelp && <p className="rent-payments__help" id={helpId}>{copy.AMOUNT_HINT}</p>}
              </>
            )}
          </Field>
          <Field label={copy.METHOD_LABEL}>
            {({ id, describedBy }) => (
              <select className="field__control" id={id} aria-describedby={describedBy} value={values.method} onChange={setField('method')}>
                {METHODS.map((method) => (
                  <option key={method} value={method}>{copy.METHOD_NAMES[method]}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label={copy.PAID_ON_LABEL}>
            {({ id, describedBy }) => (
              <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={values.paidOn} onChange={setField('paidOn')} />
            )}
          </Field>
          <Field label={copy.NOTE_LABEL}>
            {({ id, describedBy }) => (
              <input className="field__control" id={id} aria-describedby={describedBy} value={values.note} onChange={setField('note')} />
            )}
          </Field>
        </form>
      </section>
      {/* A child of the panel's body, not of the form, so it sticks over the whole panel. */}
      <SlideOverActions>
        <Button className="rent-payments__submit" type="submit" form={formId} variant="primary" disabled={saving}>{copy.ADD_PAYMENT}</Button>
        {Number(values.amount) > 0 && (
          <span className="rent-payments__will-be">{copy.willBePaid(money(paidCents + toCents(values.amount)))}</span>
        )}
        <Button className="rent-payments__close" onClick={onClose}>{copy.CLOSE}</Button>
      </SlideOverActions>
    </>
  );
}

AddPayment.propTypes = {
  remainingCents: PropTypes.number,
  paidCents: PropTypes.number.isRequired,
  today: PropTypes.string.isRequired,
  onAdd: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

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
}) {
  const {
    paidCents, remainingCents, extraCents, status,
  } = paymentStatus({ rentCents, payments });
  const [message, setMessage] = useState(null);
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

  const remove = async (payment) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.CONFIRM_REMOVE_PAYMENT)) return;
    const result = await onRemove(payment.id);
    setMessage(result.ok ? null : copy.errorMessage(result.code));
  };
  const removeButton = (payment) => (
    <Button size="sm" variant="ghost" aria-label={copy.removePayment(copy.shortDate(payment.paidOn))} onClick={() => remove(payment)}>{copy.DELETE}</Button>
  );
  const note = (payment) => payment.note || copy.NO_NOTE;
  const columns = [
    {
      key: 'paidOn',
      header: copy.PAID_ON_HEADER,
      render: (row) => (row.total ? <span className="rent-payments__muted">{copy.TOTAL_PAID}</span> : (
        <>
          <span className="rent-payments__block">{copy.shortDate(row.paidOn)}</span>
          <span className="rent-payments__block rent-payments__muted">{note(row)}</span>
        </>
      )),
    },
    {
      key: 'amount',
      header: copy.AMOUNT_HEADER,
      align: 'end',
      render: (row) => (
        <strong className="rent-payments__amount">
          {row.total ? money(paidCents) : copy.formatPrice(row.amount)}
        </strong>
      ),
    },
    { key: 'method', header: copy.METHOD_HEADER, render: (row) => (row.total ? '' : copy.METHOD_NAMES[row.method]) },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (row) => (row.total ? '' : removeButton(row)),
    },
  ];
  // The total is the table's last row, so DataTable can draw it.
  const table = (
    <DataTable
      caption={copy.PAYMENTS_CAPTION}
      columns={columns}
      rows={[...payments, { id: 'total', total: true }]}
      rowKey={(payment) => payment.id}
      emptyMessage={copy.NO_PAYMENTS}
    />
  );
  const list = (
    <div>
      <ul className="rent-payments__list">
        {payments.map((payment) => (
          <li key={payment.id} className="rent-payments__item">
            <span className="rent-payments__item-text">
              <strong className="rent-payments__amount">{copy.formatPrice(payment.amount)}</strong>
              <span className="rent-payments__muted">
                {copy.methodLine(
                  copy.shortDate(payment.paidOn),
                  copy.METHOD_NAMES[payment.method],
                  note(payment),
                )}
              </span>
            </span>
            {removeButton(payment)}
          </li>
        ))}
      </ul>
      <p className="rent-payments__total">
        <span className="rent-payments__muted">{copy.TOTAL_PAID}</span>
        <strong>{money(paidCents)}</strong>
      </p>
    </div>
  );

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
      <section className="rent-payments__section">
        <div className="rent-payments__head">
          <h3 className="rent-payments__title">{copy.HOW_MUCH_MISSING}</h3>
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
        {caption && <p className="rent-payments__muted">{sentence}</p>}
      </section>
      <section className="rent-payments__section">
        <h3 className="rent-payments__title">{copy.PAYMENTS_CAPTION}</h3>
        {message && <p className="text-md" role="alert">{message}</p>}
        {payments.length === 0 && <p className="rent-payments__muted">{copy.NO_PAYMENTS}</p>}
        {payments.length > 0 && (wide ? table : list)}
      </section>
      {/* A new form after each payment or month, so the amount offered is the new balance. */}
      <AddPayment
        key={`${month}|${payments.length}`}
        remainingCents={remainingCents}
        paidCents={paidCents}
        today={today}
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
  onMonth: PropTypes.func,
  onAdd: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
