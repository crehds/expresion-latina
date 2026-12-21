/**
 * The payments of a rent or of a teacher's month: a table when `wide`, a list on a
 * phone, with their total, and the delete of each one after a confirmation. `copy`
 * is the screen's words and formatters. `onRemove(id)` resolves to a result; the
 * parent reloads the payments.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import Button from '../Button/Button';
import DataTable from '../DataTable/DataTable';

import './css/payment-list.css';

export default function PaymentList({
  title, payments, paidCents, wide, copy, onRemove,
}) {
  const [message, setMessage] = useState(null);
  const total = copy.formatPrice(paidCents / 100);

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
      render: (row) => (row.total ? <span className="payments__muted">{copy.TOTAL_PAID}</span> : (
        <>
          <span className="payments__block">{copy.shortDate(row.paidOn)}</span>
          <span className="payments__block payments__muted">{note(row)}</span>
        </>
      )),
    },
    {
      key: 'amount',
      header: copy.AMOUNT_HEADER,
      align: 'end',
      render: (row) => (
        <strong className="payments__amount">
          {row.total ? total : copy.formatPrice(row.amount)}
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
      caption={title}
      columns={columns}
      rows={[...payments, { id: 'total', total: true }]}
      rowKey={(payment) => payment.id}
      emptyMessage={copy.NO_PAYMENTS}
    />
  );
  const list = (
    <div>
      <ul className="payment-list__items">
        {payments.map((payment) => (
          <li key={payment.id} className="payment-list__item">
            <span className="payment-list__text">
              <strong className="payments__amount">{copy.formatPrice(payment.amount)}</strong>
              <span className="payments__muted">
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
      <p className="payment-list__total">
        <span className="payments__muted">{copy.TOTAL_PAID}</span>
        <strong>{total}</strong>
      </p>
    </div>
  );

  return (
    <section className="payments__section">
      <h3 className="payments__title">{title}</h3>
      {message && <p className="text-md" role="alert">{message}</p>}
      {payments.length === 0 && <p className="payments__muted">{copy.NO_PAYMENTS}</p>}
      {payments.length > 0 && (wide ? table : list)}
    </section>
  );
}

PaymentList.propTypes = {
  title: PropTypes.string.isRequired,
  payments: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    amount: PropTypes.number,
    method: PropTypes.string,
    paidOn: PropTypes.string,
    note: PropTypes.string,
  })).isRequired,
  paidCents: PropTypes.number.isRequired,
  wide: PropTypes.bool.isRequired,
  copy: PropTypes.shape({
    CONFIRM_REMOVE_PAYMENT: PropTypes.string,
    DELETE: PropTypes.string,
    NO_NOTE: PropTypes.string,
    NO_PAYMENTS: PropTypes.string,
    TOTAL_PAID: PropTypes.string,
    PAID_ON_HEADER: PropTypes.string,
    AMOUNT_HEADER: PropTypes.string,
    METHOD_HEADER: PropTypes.string,
    ACTIONS_HEADER: PropTypes.string,
    METHOD_NAMES: PropTypes.objectOf(PropTypes.string),
    errorMessage: PropTypes.func,
    formatPrice: PropTypes.func,
    shortDate: PropTypes.func,
    methodLine: PropTypes.func,
    removePayment: PropTypes.func,
  }).isRequired,
  onRemove: PropTypes.func.isRequired,
};
