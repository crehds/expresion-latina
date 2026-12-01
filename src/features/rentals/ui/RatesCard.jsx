/**
 * The hourly rate (S1): a card with the price ranges of the room, so a price can
 * differ by time of day later, and a panel to add or edit one. A range that
 * overlaps another is refused by the database (OVERLAP).
 *
 * shortcut: rates are kept for the first room; add a room select here when the
 * academy gets a second room.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, Card, DataTable, Field, RowActions, SlideOver, SlideOverActions,
} from '../../../components';
import { toMinutes } from '../domain/openingHours';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

function RateForm({ rate = undefined, onSave, onCancel }) {
  const [values, setValues] = useState(() => ({
    startsAt: rate?.startsAt ?? '',
    endsAt: rate?.endsAt ?? '',
    hourlyPrice: rate ? String(rate.hourlyPrice) : '',
  }));
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const submit = async (event) => {
    event.preventDefault();
    let problem = null;
    const ordered = values.startsAt && values.endsAt
      && toMinutes(values.startsAt) < toMinutes(values.endsAt);
    if (!ordered) {
      problem = copy.TIMES_INVALID;
    } else if (!values.hourlyPrice.trim() || !(Number(values.hourlyPrice) >= 0)) {
      problem = copy.PRICE_INVALID;
    }
    setMessage(problem);
    if (problem) return;
    setSaving(true);
    const result = await onSave({
      startsAt: values.startsAt, endsAt: values.endsAt, hourlyPrice: Number(values.hourlyPrice),
    });
    setSaving(false);
    if (!result.ok) setMessage(copy.errorMessage(result.code, copy.RATE_ERRORS));
  };

  return (
    <form className="rentals-form" noValidate onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      <Field label={copy.FROM_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} type="time" value={values.startsAt} onChange={setField('startsAt')} />
        )}
      </Field>
      <Field label={copy.TO_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} type="time" value={values.endsAt} onChange={setField('endsAt')} />
        )}
      </Field>
      <Field label={copy.PRICE_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} inputMode="decimal" value={values.hourlyPrice} onChange={setField('hourlyPrice')} />
        )}
      </Field>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{copy.SAVE_RATE}</Button>
        <Button disabled={saving} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

const rateShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  startsAt: PropTypes.string.isRequired,
  endsAt: PropTypes.string.isRequired,
  hourlyPrice: PropTypes.number.isRequired,
});

RateForm.propTypes = {
  rate: rateShape,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

/** `onSave(rateOrNull, fields)` and `onRemove(rate)` resolve to results. */
export default function RatesCard({ rates, onSave, onRemove }) {
  const [panel, setPanel] = useState({ open: false, target: 'new' });
  const [message, setMessage] = useState(null);
  const editing = rates.find((rate) => rate.id === panel.target);
  const open = (target) => { setMessage(null); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  const save = async (fields) => {
    const result = await onSave(editing ?? null, fields);
    if (result.ok) close();
    return result;
  };

  const remove = async (rate) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.CONFIRM_DELETE_RATE)) return;
    const result = await onRemove(rate);
    setMessage(result.ok ? null : copy.errorMessage(result.code));
  };

  const columns = [
    { key: 'startsAt', header: copy.FROM_LABEL },
    { key: 'endsAt', header: copy.TO_LABEL },
    {
      key: 'hourlyPrice', header: copy.PRICE_HEADER, align: 'end', render: (rate) => copy.formatPrice(rate.hourlyPrice),
    },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (rate) => {
        const name = copy.rateName(rate.startsAt, rate.endsAt);
        return (
          <RowActions>
            <Button size="sm" aria-label={`${copy.EDIT} ${name}`} onClick={() => open(rate.id)}>{copy.EDIT}</Button>
            <Button size="sm" variant="danger" aria-label={`${copy.DELETE} ${name}`} onClick={() => remove(rate)}>{copy.DELETE}</Button>
          </RowActions>
        );
      },
    },
  ];

  return (
    <Card title={copy.RATES_TITLE} footer={<Button onClick={() => open('new')}>{copy.ADD_RATE}</Button>}>
      {message && <p className="text-md" role="alert">{message}</p>}
      <DataTable
        caption={copy.RATES_CAPTION}
        columns={columns}
        rows={rates}
        rowKey={(rate) => rate.id}
        emptyMessage={copy.NO_RATES}
      />
      <SlideOver open={panel.open} title={editing ? copy.EDIT_RATE : copy.NEW_RATE} onClose={close}>
        <RateForm key={panel.target} rate={editing} onSave={save} onCancel={close} />
      </SlideOver>
    </Card>
  );
}

RatesCard.propTypes = {
  rates: PropTypes.arrayOf(rateShape).isRequired,
  onSave: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};
