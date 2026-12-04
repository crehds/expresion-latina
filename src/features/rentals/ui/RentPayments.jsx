/**
 * The payments of one rent (S3, A5), for a rental or for a month of a rented
 * course: what is owed, what was paid, what is missing, the payments, and a form
 * to record one. `rentCents` is null when no rate covers the rent. `onAdd(fields)`
 * and `onRemove(id)` resolve to results; the parent reloads the payments.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, DataTable, Field, RowActions,
} from '../../../components';
import { formatDateOnly } from '../../../shared/dateOnly';
import { isIsoDate } from '../../../shared/limaCalendar';
import paymentStatus from '../domain/payments';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

const METHODS = Object.keys(copy.METHOD_NAMES);

export const money = (cents) => (cents === null ? copy.NO_PRICE : copy.formatPrice(cents / 100));

function AddPayment({ remainingCents = undefined, today, onAdd }) {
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

  return (
    <form className="rentals-form" noValidate onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      <Field label={copy.AMOUNT_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} inputMode="decimal" value={values.amount} onChange={setField('amount')} />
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
      <Button type="submit" variant="primary" disabled={saving}>{copy.ADD_PAYMENT}</Button>
    </form>
  );
}

AddPayment.propTypes = {
  remainingCents: PropTypes.number,
  today: PropTypes.string.isRequired,
  onAdd: PropTypes.func.isRequired,
};

export default function RentPayments({
  rentCents = undefined, payments, today, onAdd, onRemove,
}) {
  const {
    paidCents, remainingCents, extraCents, status,
  } = paymentStatus({ rentCents, payments });
  const [message, setMessage] = useState(null);
  const stateWord = {
    paid: copy.PAID, overpaid: copy.overpaid(money(extraCents)), pending: copy.PENDING,
  }[status];

  const remove = async (payment) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.CONFIRM_REMOVE_PAYMENT)) return;
    const result = await onRemove(payment.id);
    setMessage(result.ok ? null : copy.errorMessage(result.code));
  };

  const columns = [
    { key: 'paidOn', header: copy.PAID_ON_HEADER, render: (payment) => formatDateOnly(payment.paidOn) },
    {
      key: 'amount', header: copy.AMOUNT_HEADER, align: 'end', render: (payment) => copy.formatPrice(payment.amount),
    },
    { key: 'method', header: copy.METHOD_HEADER, render: (payment) => copy.METHOD_NAMES[payment.method] },
    { key: 'note', header: copy.NOTE_HEADER },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (payment) => (
        <RowActions>
          <Button size="sm" variant="danger" aria-label={copy.removePayment(formatDateOnly(payment.paidOn))} onClick={() => remove(payment)}>{copy.DELETE}</Button>
        </RowActions>
      ),
    },
  ];

  return (
    <div className="rent-payments">
      <div className="rent-payments__summary text-md">
        <p>{`${copy.SUMMARY_RENT}: ${money(rentCents)}`}</p>
        <p>{`${copy.SUMMARY_PAID}: ${money(paidCents)}`}</p>
        {remainingCents !== null && <p>{`${copy.SUMMARY_MISSING}: ${money(remainingCents)}`}</p>}
        <p>{`${copy.SUMMARY_STATUS}: ${stateWord}`}</p>
      </div>
      {message && <p className="text-md" role="alert">{message}</p>}
      <DataTable
        caption={copy.PAYMENTS_CAPTION}
        columns={columns}
        rows={payments}
        rowKey={(payment) => payment.id}
        emptyMessage={copy.NO_PAYMENTS}
      />
      {/* A new form after each payment, so the amount offered is the new balance. */}
      <AddPayment
        key={payments.length}
        remainingCents={remainingCents}
        today={today}
        onAdd={onAdd}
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
  })).isRequired,
  today: PropTypes.string.isRequired,
  onAdd: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};
