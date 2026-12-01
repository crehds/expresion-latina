/**
 * The form of one rental (S2, S5, S6, A3): who rents, when, and the agreed rent.
 * The rent follows the hours times the rate until the admin types one. Before
 * saving it checks the opening hours and what already occupies the room that
 * day (the classes of the catalog and the other rentals); a class in the way
 * can be cancelled from here, which is how the admin frees the slot (L5). The
 * database stays the authority: its refusal shows a fixed message.
 *
 * `initial` optionally fills the date, hours and room of a new rental.
 * `rows` are the catalog rows; `onSave(fields)` and `onCancelClass(cancel)`
 * resolve to results; the parent reloads the data, which changes `rows`.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Button, Field, SlideOverActions } from '../../../components';
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import { isIsoDate } from '../../../shared/limaCalendar';
import { sessionsOnDates } from '../../catalog/domain/academyRows';
import { isWithinOpeningHours, toMinutes } from '../domain/openingHours';
import { firstClash, occupancyOf } from '../domain/occupancy';
import { defaultRentCents } from '../domain/rent';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

const centsText = (cents) => (cents === null ? '' : (cents / 100).toFixed(2));

export default function RentalForm({
  rental = undefined, initial = undefined, rows, renters, rates, rentals,
  onSave, onCancelClass, onCancel,
}) {
  const [values, setValues] = useState(() => ({
    renterId: rental?.renterId ?? '',
    roomId: rental?.roomId ?? initial?.roomId ?? rows.rooms[0]?.id ?? '',
    date: rental?.date ?? initial?.date ?? '',
    startsAt: rental?.startsAt ?? initial?.startsAt ?? '',
    endsAt: rental?.endsAt ?? initial?.endsAt ?? '',
    rent: rental ? rental.rent.toFixed(2) : '',
    note: rental?.note ?? '',
  }));
  // An agreed rent of a saved rental never follows the times by itself.
  const [rentTouched, setRentTouched] = useState(Boolean(rental));
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const hasTimes = Boolean(values.startsAt && values.endsAt);
  const ordered = hasTimes && toMinutes(values.startsAt) < toMinutes(values.endsAt);
  const suggested = ordered
    ? centsText(defaultRentCents(values, rates.filter((rate) => rate.roomId === values.roomId)))
    : '';
  const rent = rentTouched ? values.rent : suggested;

  const room = rows.rooms.find((candidate) => candidate.id === values.roomId);
  const hoursProblem = hasTimes && !isWithinOpeningHours(values.startsAt, values.endsAt);
  let clash = null;
  if (room && isIsoDate(values.date) && hasTimes && !hoursProblem) {
    const { sessions, timeSlots } = sessionsOnDates(rows, { dates: [values.date], days });
    clash = firstClash(
      values,
      occupancyOf({
        date: values.date, room, sessions, timeSlots, rentals,
      }),
      { ignoreId: rental?.id },
    );
  }
  const blocked = hoursProblem || Boolean(clash);

  const className = (session) => copy.classNameOf(
    rows.genres.find((g) => g.id === session.genreId)?.name ?? session.genreId,
    session.level,
  );
  const clashText = () => {
    if (clash.kind === 'rental') {
      return copy.clashWithRental(clash.source.renterName ?? '', clash.startsAt, clash.endsAt);
    }
    return copy.clashWithClass(className(clash.source), clash.startsAt, clash.endsAt);
  };

  const cancelClass = async () => {
    const slot = rows.cycleSlots.find((s) => s.id === clash.source.id.split(':')[0]);
    const cycle = rows.courseCycles.find((c) => c.id === slot?.cycle_id);
    const startsAt = slot?.starts_at.slice(0, 5);
    const { startsAt: from, endsAt: to } = clash;
    const day = formatDateOnly(values.date);
    const question = copy.confirmCancelClass(className(clash.source), day, from, to);
    // eslint-disable-next-line no-alert -- cancelling a class is serious, one native confirmation
    if (!window.confirm(question)) return;
    setBusy(true);
    const result = await onCancelClass({ courseId: cycle?.course_id, date: values.date, startsAt });
    setBusy(false);
    setMessage(result.ok ? null : copy.errorMessage(result.code, copy.CANCEL_ERRORS));
  };

  const validate = () => {
    if (!values.renterId) return copy.RENTER_REQUIRED;
    if (!isIsoDate(values.date)) return copy.DATE_INVALID;
    if (!hasTimes || !ordered) return copy.TIMES_INVALID;
    if (!rent.trim() || !(Number(rent) >= 0)) return copy.RENT_INVALID;
    return null;
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate();
    setMessage(problem);
    if (problem) return;
    setBusy(true);
    const result = await onSave({
      roomId: values.roomId,
      renterId: values.renterId,
      date: values.date,
      startsAt: values.startsAt,
      endsAt: values.endsAt,
      rent: Number(rent),
      note: values.note.trim() || null,
    });
    setBusy(false);
    if (!result.ok) setMessage(copy.errorMessage(result.code, copy.RENTAL_ERRORS));
  };

  return (
    <form className="rentals-form" noValidate onSubmit={submit}>
      {message && <p className="text-md" role="alert">{message}</p>}
      {renters.length === 0 ? (
        <p className="text-md rentals-form__note">
          {`${copy.NO_RENTERS_YET} `}
          <Link to="/admin/renters">{copy.ADD_RENTER_LINK}</Link>
        </p>
      ) : (
        <Field label={copy.RENTER_LABEL}>
          {({ id, describedBy }) => (
            <select className="field__control" id={id} aria-describedby={describedBy} value={values.renterId} onChange={setField('renterId')}>
              <option value="">{copy.CHOOSE}</option>
              {renters.map((renter) => (
                <option key={renter.id} value={renter.id}>{renter.name}</option>
              ))}
            </select>
          )}
        </Field>
      )}
      {rows.rooms.length > 1 && (
        <Field label={copy.ROOM_LABEL}>
          {({ id, describedBy }) => (
            <select className="field__control" id={id} aria-describedby={describedBy} value={values.roomId} onChange={setField('roomId')}>
              {rows.rooms.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>{candidate.name}</option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label={copy.DATE_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={values.date} onChange={setField('date')} />
        )}
      </Field>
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
      {hoursProblem && <p className="text-md rentals-form__note">{copy.OUTSIDE_HOURS}</p>}
      {clash && (
        <div className="rentals-form__clash">
          <p className="text-md">{clashText()}</p>
          {clash.kind === 'class' && (
            <Button size="sm" disabled={busy} onClick={cancelClass}>{copy.CANCEL_CLASS}</Button>
          )}
        </div>
      )}
      <Field label={copy.RENT_LABEL}>
        {({ id, describedBy }) => (
          <input
            className="field__control"
            id={id}
            aria-describedby={describedBy}
            inputMode="decimal"
            value={rent}
            onChange={(event) => { setRentTouched(true); setField('rent')(event); }}
          />
        )}
      </Field>
      {!rentTouched && ordered && suggested === '' && <p className="text-md rentals-form__note">{copy.NO_RATE}</p>}
      <Field label={copy.NOTE_LABEL}>
        {({ id, describedBy }) => (
          <textarea className="field__control" id={id} aria-describedby={describedBy} value={values.note} onChange={setField('note')} />
        )}
      </Field>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={busy || blocked}>
          {rental ? copy.SAVE : copy.CREATE_RENTAL}
        </Button>
        <Button disabled={busy} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

const namedShape = PropTypes.shape({ id: PropTypes.string, name: PropTypes.string });
const rentalShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  roomId: PropTypes.string.isRequired,
  renterId: PropTypes.string,
  renterName: PropTypes.string,
  date: PropTypes.string.isRequired,
  startsAt: PropTypes.string.isRequired,
  endsAt: PropTypes.string.isRequired,
  rent: PropTypes.number.isRequired,
  note: PropTypes.string,
});

RentalForm.propTypes = {
  rental: rentalShape,
  // Optional values of a new rental (a free gap of the agenda).
  initial: PropTypes.shape({
    roomId: PropTypes.string,
    date: PropTypes.string,
    startsAt: PropTypes.string,
    endsAt: PropTypes.string,
  }),
  rows: PropTypes.shape({
    rooms: PropTypes.arrayOf(namedShape).isRequired,
    genres: PropTypes.arrayOf(namedShape).isRequired,
    courseCycles: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    cycleSlots: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  }).isRequired,
  renters: PropTypes.arrayOf(namedShape).isRequired,
  rates: PropTypes.arrayOf(PropTypes.shape({ roomId: PropTypes.string })).isRequired,
  rentals: PropTypes.arrayOf(rentalShape).isRequired,
  onSave: PropTypes.func.isRequired,
  onCancelClass: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
