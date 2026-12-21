/**
 * The form to record a payment, with the bar that submits it, for the panel of a
 * rent or of a teacher. Render it as a direct child of the panel's body so the bar
 * sticks over the whole panel. `copy` is the screen's words (the labels, the two
 * validation messages, `errorMessage(code, PAYMENT_ERRORS)`, the method names).
 * `help(amount)` and `willBe(amount)` get the typed text and return what to say,
 * or a falsy value for nothing. `onAdd(fields)` resolves to a result: a saved
 * payment empties the form, a refusal keeps what was typed. Give it a new `key`
 * to offer another `startingAmount`.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';

import { isIsoDate } from '../../shared/limaCalendar';
import Button from '../Button/Button';
import Field from '../Field/Field';
import { SlideOverActions } from '../SlideOver/SlideOver';

import './css/payment-form.css';

export default function PaymentForm({
  title, copy, today, startingAmount = '', placeholder = undefined, parseAmount = Number,
  help, willBe, onAdd, onClose,
}) {
  const formId = useId();
  const helpId = useId();
  const blank = {
    amount: startingAmount, method: 'cash', paidOn: today, note: '',
  };
  const [values, setValues] = useState(blank);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const submit = async (event) => {
    event.preventDefault();
    const amount = parseAmount(values.amount);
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
    if (result.ok) setValues(blank);
    else setMessage(copy.errorMessage(result.code, copy.PAYMENT_ERRORS));
  };

  const helpText = help(values.amount);
  const barText = willBe(values.amount);

  return (
    <>
      <section className="payments__section">
        <h3 className="payments__title">{title}</h3>
        <form id={formId} className="payment-form" noValidate onSubmit={submit}>
          {message && <p className="text-md payment-form__message" role="alert">{message}</p>}
          <Field label={copy.AMOUNT_LABEL}>
            {({ id, describedBy }) => (
              <>
                <input className="field__control" id={id} aria-describedby={[describedBy, helpText && helpId].filter(Boolean).join(' ') || undefined} inputMode="decimal" placeholder={placeholder} value={values.amount} onChange={setField('amount')} />
                {helpText && <p className="payment-form__help" id={helpId}>{helpText}</p>}
              </>
            )}
          </Field>
          <Field label={copy.METHOD_LABEL}>
            {({ id, describedBy }) => (
              <select className="field__control" id={id} aria-describedby={describedBy} value={values.method} onChange={setField('method')}>
                {Object.entries(copy.METHOD_NAMES).map(([method, name]) => (
                  <option key={method} value={method}>{name}</option>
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
        <Button className="payment-form__submit" type="submit" form={formId} variant="primary" disabled={saving}>{copy.ADD_PAYMENT}</Button>
        {barText && <span className="payment-form__will-be">{barText}</span>}
        <Button className="payment-form__close" onClick={onClose}>{copy.CLOSE}</Button>
      </SlideOverActions>
    </>
  );
}

PaymentForm.propTypes = {
  title: PropTypes.string.isRequired,
  copy: PropTypes.shape({
    AMOUNT_LABEL: PropTypes.string,
    METHOD_LABEL: PropTypes.string,
    PAID_ON_LABEL: PropTypes.string,
    NOTE_LABEL: PropTypes.string,
    AMOUNT_INVALID: PropTypes.string,
    PAID_ON_INVALID: PropTypes.string,
    ADD_PAYMENT: PropTypes.string,
    CLOSE: PropTypes.string,
    METHOD_NAMES: PropTypes.objectOf(PropTypes.string),
    PAYMENT_ERRORS: PropTypes.objectOf(PropTypes.string),
    errorMessage: PropTypes.func,
  }).isRequired,
  today: PropTypes.string.isRequired,
  startingAmount: PropTypes.string,
  placeholder: PropTypes.string,
  parseAmount: PropTypes.func,
  help: PropTypes.func.isRequired,
  willBe: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
