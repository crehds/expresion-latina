/**
 * "Registrar acuerdo" with a renter (odd/tasks/single-class-rental-changes S4): what they agreed
 * and, if there was one, the refund. A repeating rental also asks which of its `months`
 * (`{ value, label }`, value 'YYYY-MM'). `paidLine(month)` says what was paid and
 * `refundableCents(month)` is what of it was not returned yet. `onSave` gets
 * `{ text, month?, amount?, method?, refundedOn? }` and resolves to a result.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { isIsoDate } from '../../../shared/limaCalendar';
import { toCents } from '../domain/rent';
import { money } from './RentPayments';
import * as changes from './rentalChangesCopy';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

const AMOUNT = /^\d+(\.\d{1,2})?$/;

export default function AgreementForm({
  months = undefined, initialMonth = undefined, paidLine, refundableCents, today, onSave, onCancel,
}) {
  const [values, setValues] = useState({
    month: initialMonth ?? '', text: '', refund: false, amount: '', method: 'cash', date: today,
  });
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const problem = () => {
    const text = values.text.trim();
    if (!text) return changes.TEXT_REQUIRED;
    if (text.length > 500) return changes.TEXT_TOO_LONG;
    if (!values.refund) return null;
    const amount = values.amount.trim();
    if (!AMOUNT.test(amount) || !(Number(amount) > 0)) return copy.AMOUNT_INVALID;
    const left = Math.max(0, refundableCents(values.month));
    if (toCents(amount) > left) return changes.refundLimit(money(left));
    return isIsoDate(values.date) ? null : changes.REFUND_DATE_INVALID;
  };

  const submit = async (event) => {
    event.preventDefault();
    const found = problem();
    setMessage(found);
    if (found) return;
    setBusy(true);
    const result = await onSave({
      text: values.text.trim(),
      ...(months && { month: `${values.month}-01` }),
      ...(values.refund && {
        amount: Number(values.amount), method: values.method, refundedOn: values.date,
      }),
    });
    if (!result.ok) {
      setBusy(false);
      setMessage(copy.errorMessage(result.code));
    }
  };

  return (
    <form className="rentals-form" noValidate aria-label={changes.REGISTER} onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      {months && (
        <Field label={changes.MONTH_LABEL} hint={changes.MONTH_HINT}>
          {({ id, describedBy }) => (
            <select className="field__control" id={id} aria-describedby={describedBy} value={values.month} onChange={setField('month')}>
              {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          )}
        </Field>
      )}
      <Field label={changes.WHAT_LABEL} hint={changes.PRIVATE_HINT}>
        {({ id, describedBy }) => (
          <textarea className="field__control" id={id} aria-describedby={describedBy} rows={3} value={values.text} onChange={setField('text')} />
        )}
      </Field>
      <label className="rentals-form__switch text-md" htmlFor="rental-refund">
        <input
          id="rental-refund"
          type="checkbox"
          checked={values.refund}
          onChange={(event) => setValues((previous) => ({
            ...previous, refund: event.target.checked,
          }))}
        />
        {changes.HAD_REFUND}
      </label>
      {values.refund && (
        <>
          <Field label={changes.AMOUNT_LABEL} hint={paidLine(values.month)}>
            {({ id, describedBy }) => (
              <span className="rentals-form__amount">
                <span aria-hidden="true">S/</span>
                <input className="field__control" id={id} aria-describedby={describedBy} inputMode="decimal" value={values.amount} onChange={setField('amount')} />
              </span>
            )}
          </Field>
          <div className="rentals-form__pair">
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
                <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={values.date} onChange={setField('date')} />
              )}
            </Field>
          </div>
        </>
      )}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={busy}>{changes.SAVE_AGREEMENT}</Button>
        <Button disabled={busy} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

AgreementForm.propTypes = {
  months: PropTypes.arrayOf(PropTypes.shape({
    value: PropTypes.string.isRequired, label: PropTypes.string.isRequired,
  })),
  initialMonth: PropTypes.string,
  paidLine: PropTypes.func.isRequired,
  refundableCents: PropTypes.func.isRequired,
  today: PropTypes.string.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
