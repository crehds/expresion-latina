/**
 * The three fields of a payment (S5): amount, method and date. `value` is
 * `{ amount, method, paidOn }`, `errors` a map of messages per field; `onChange(nextValue)`.
 * A payment cannot be dated after today in Lima, so the date picker stops there; the form that
 * owns the payment checks the rest (`paymentErrors`).
 */
import PropTypes from 'prop-types';

import { Field } from '../../../components';
import { todayInLima } from '../../../shared/limaCalendar';
import { METHOD_LABEL } from './subscriptionsCopy';
import { COPY } from './person/personCopy';

import './css/payment-fields.css';

export default function PaymentFields({ value, onChange, errors = {} }) {
  const set = (key) => (event) => onChange({ ...value, [key]: event.target.value });
  return (
    <div className="payment-fields">
      <Field label="Monto" error={errors.amount}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            className="field__control"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={value.amount ?? ''}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            onChange={set('amount')}
          />
        )}
      </Field>
      <Field label="Medio" error={errors.method}>
        {({ id, describedBy, invalid }) => (
          <select
            id={id}
            className="field__control"
            value={value.method ?? ''}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            onChange={set('method')}
          >
            <option value="">{COPY.choose}</option>
            {Object.entries(METHOD_LABEL).map(([method, label]) => (
              <option key={method} value={method}>{label}</option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Fecha del pago" error={errors.paidOn}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            className="field__control"
            type="date"
            max={todayInLima(new Date())}
            value={value.paidOn ?? ''}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            onChange={set('paidOn')}
          />
        )}
      </Field>
    </div>
  );
}

PaymentFields.propTypes = {
  value: PropTypes.shape({
    amount: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    method: PropTypes.string,
    paidOn: PropTypes.string,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  errors: PropTypes.shape({
    amount: PropTypes.string, method: PropTypes.string, paidOn: PropTypes.string,
  }),
};
