/**
 * The hourly rate (S1): the page body with the price ranges of the room, so a price can
 * differ by time of day later, and a panel to add or edit one. A range that
 * overlaps another is refused by the database (OVERLAP). A rate belongs to a
 * room: with more than one room the form asks which and the table names it.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  AdminPage, Button, DataTable, Field, RowActions, SlideOver, SlideOverActions,
} from '../../../components';
import { toMinutes } from '../domain/openingHours';
import PageState from './PageState';
import * as copy from './rentalsAdminCopy';
import * as ratesCopy from './rentalsRatesCopy';

import './css/rentals-admin.css';

function RateForm({
  rate = undefined, rooms = [], onSave, onCancel,
}) {
  const [values, setValues] = useState(() => ({
    roomId: rate?.roomId ?? rooms[0]?.id ?? '',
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
      roomId: values.roomId,
      startsAt: values.startsAt,
      endsAt: values.endsAt,
      hourlyPrice: Number(values.hourlyPrice),
    });
    setSaving(false);
    if (!result.ok) setMessage(copy.errorMessage(result.code, copy.RATE_ERRORS));
  };

  return (
    <form className="rentals-form" noValidate onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      {rooms.length > 1 && (
        <Field label={copy.ROOM_LABEL}>
          {({ id, describedBy }) => (
            <select className="field__control" id={id} aria-describedby={describedBy} value={values.roomId} onChange={setField('roomId')}>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
          )}
        </Field>
      )}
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

const roomsShape = PropTypes.arrayOf(PropTypes.shape({
  id: PropTypes.string.isRequired, name: PropTypes.string.isRequired,
})).isRequired;

RateForm.propTypes = {
  rate: rateShape,
  rooms: roomsShape,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

/**
 * `onSave(rateOrNull, fields)` (fields name the room) and `onRemove(rate)` resolve to results.
 * `coverage` is drawn above the table and `children` below it, once there is a rate.
 */
export default function RatesCard({
  rates, rooms = [], onSave, onRemove, coverage = undefined, children = undefined,
}) {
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

  const roomName = (rate) => rooms.find((room) => room.id === rate.roomId)?.name ?? '';
  const columns = [
    ...(rooms.length > 1 ? [{ key: 'room', header: copy.ROOM_LABEL, render: roomName }] : []),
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
        const name = copy.rateName(rate.startsAt, rate.endsAt, rooms.length > 1 ? roomName(rate) : '');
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
    <AdminPage
      title={copy.RATES_PAGE_TITLE}
      description={ratesCopy.RATES_CONTEXT}
      actions={<Button variant="primary" onClick={() => open('new')}>{copy.ADD_RATE}</Button>}
    >
      {message && <p className="text-md" role="alert">{message}</p>}
      {rates.length === 0 ? (
        <PageState kind="empty" message={copy.NO_RATES} action={<Button onClick={() => open('new')}>{copy.ADD_RATE}</Button>} />
      ) : (
        <>
          {coverage}
          <DataTable
            stacked
            caption={copy.RATES_CAPTION}
            columns={columns}
            rows={rates}
            rowKey={(rate) => rate.id}
            emptyMessage={copy.NO_RATES}
          />
          {children}
        </>
      )}
      <SlideOver open={panel.open} title={editing ? copy.EDIT_RATE : copy.NEW_RATE} onClose={close}>
        <RateForm key={panel.target} rate={editing} rooms={rooms} onSave={save} onCancel={close} />
      </SlideOver>
    </AdminPage>
  );
}

RatesCard.propTypes = {
  rates: PropTypes.arrayOf(rateShape).isRequired,
  rooms: roomsShape,
  onSave: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  coverage: PropTypes.node,
  children: PropTypes.node,
};
