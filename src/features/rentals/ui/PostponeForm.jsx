/**
 * "Postergar alquiler" (odd/tasks/single-class-rental-changes S4): another date and hours in the
 * same room, with an optional reason. The room is checked here; the database is the authority.
 * `onSave(slot)` resolves to a result.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { isIsoDate } from '../../../shared/limaCalendar';
import { isWithinOpeningHours } from '../domain/openingHours';
import { clashWords, dateClash } from './dateClash';
import * as changes from './rentalChangesCopy';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

export default function PostponeForm({
  rental, rows, rentals, recurringRentals, cancellations, today, onSave, onCancel,
}) {
  const [values, setValues] = useState({
    date: '', startsAt: rental.startsAt, endsAt: rental.endsAt, reason: '',
  });
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const room = rows.rooms.find((candidate) => candidate.id === rental.roomId);
  const hasTimes = Boolean(values.startsAt && values.endsAt);
  const inHours = hasTimes && isWithinOpeningHours(values.startsAt, values.endsAt);
  const same = values.date === rental.date
    && values.startsAt === rental.startsAt && values.endsAt === rental.endsAt;
  const clash = room && inHours && !same && isIsoDate(values.date) && values.date >= today
    ? dateClash({
      rows,
      rentals,
      recurringRentals,
      cancellations,
      room,
      date: values.date,
      slot: values,
      ignoreId: rental.id,
      singleClasses: rows.singleClassOffers,
    }) : null;

  const problem = () => {
    if (!isIsoDate(values.date)) return copy.DATE_INVALID;
    if (!hasTimes) return copy.TIMES_INVALID;
    if (!inHours) return copy.OUTSIDE_HOURS;
    if (same) return changes.SAME_SLOT;
    if (values.date < today) return changes.DATE_PAST;
    if (values.reason.trim().length > 500) return copy.REASON_TOO_LONG;
    return null;
  };

  const submit = async (event) => {
    event.preventDefault();
    const found = problem();
    setMessage(found);
    if (found) return;
    setBusy(true);
    const result = await onSave({
      date: values.date,
      startsAt: values.startsAt,
      endsAt: values.endsAt,
      reason: values.reason.trim() || null,
    });
    if (!result.ok) {
      setBusy(false);
      setMessage(copy.errorMessage(result.code, {
        OVERLAP: copy.RENTAL_ERRORS.OVERLAP, INVALID: changes.POSTPONE_INVALID,
      }));
    }
  };

  const input = (label, type, field) => (
    <Field label={label}>
      {({ id, describedBy }) => (
        <input className="field__control" id={id} aria-describedby={describedBy} type={type} value={values[field]} onChange={setField(field)} />
      )}
    </Field>
  );

  return (
    <form className="rentals-form" noValidate aria-label={changes.POSTPONE_TITLE} onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      {input(changes.NEW_DATE, 'date', 'date')}
      <div className="rentals-form__pair">
        {input(copy.FROM_LABEL, 'time', 'startsAt')}
        {input(copy.TO_LABEL, 'time', 'endsAt')}
      </div>
      {room && <p className="text-md rentals-form__muted">{changes.stillInRoom(room.name)}</p>}
      {clash && <p className="text-md rentals-form__note">{clashWords(clash, rows)}</p>}
      <Field label={changes.REASON_LABEL} hint={changes.PRIVATE_HINT}>
        {({ id, describedBy }) => (
          <textarea className="field__control" id={id} aria-describedby={describedBy} rows={3} value={values.reason} onChange={setField('reason')} />
        )}
      </Field>
      <p className="text-md rentals-form__box" role="note">
        {changes.postponeNote(
          copy.formatPrice(rental.rent),
          rental.date,
          rental.startsAt,
          rental.endsAt,
        )}
      </p>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={busy || Boolean(clash)}>{changes.POSTPONE_TITLE}</Button>
        <Button disabled={busy} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

PostponeForm.propTypes = {
  rental: PropTypes.shape({
    id: PropTypes.string.isRequired,
    roomId: PropTypes.string.isRequired,
    date: PropTypes.string.isRequired,
    startsAt: PropTypes.string.isRequired,
    endsAt: PropTypes.string.isRequired,
    rent: PropTypes.number.isRequired,
  }).isRequired,
  rows: PropTypes.shape({
    rooms: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }))
      .isRequired,
    singleClassOffers: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  rentals: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  recurringRentals: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  cancellations: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  today: PropTypes.string.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
