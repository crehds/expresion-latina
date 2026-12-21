/**
 * The form of one rental (S2, S5, S6, S9, S11, A3): who rents, when, the text
 * the public schedule shows and the agreed rent. Off, it is the rental of one
 * date, whose rent follows the hours times the rate until the admin types one.
 * On ("Se repite cada semana"), it is a rental that repeats: its weekdays, one
 * time range, its first and optional last date and an optional agreed monthly
 * rent. Before saving it checks the opening hours and what already occupies the
 * room: for one date the classes, the rentals and the dates of repeating rentals
 * (a cancelled date makes room, and a class in the way can be cancelled from
 * here, L5); for a repeating rental its occurrences of the next eight weeks
 * (or until its end), where no cancelled date makes room (L33). The database
 * stays the authority: its refusal shows a fixed message.
 *
 * A saved rental keeps its kind: `rental` or `recurring` is the one edited.
 * `initial` optionally fills the date, hours and room of a new rental. `rows`
 * are the catalog rows with the class cancellations; `rentals`,
 * `recurringRentals` and `cancellations` (of repeating rentals) come from the
 * rentals service. `onSave`, `onSaveRecurring` and `onCancelClass` resolve to
 * results; the parent reloads the data.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import {
  Button, ChipGroup, Field, SlideOverActions,
} from '../../../components';
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import { addDays, isIsoDate, weekdayOf } from '../../../shared/limaCalendar';
import { sessionsOnDates } from '../../catalog/domain/academyRows';
import { isWithinOpeningHours, toMinutes } from '../domain/openingHours';
import { firstClash, occupancyOf } from '../domain/occupancy';
import { occurrencesOf } from '../domain/recurrence';
import { defaultRentCents } from '../domain/rent';
import CancelClashingClass from './CancelClashingClass';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

const centsText = (cents) => (cents === null ? '' : (cents / 100).toFixed(2));
const WEEKDAY_OPTIONS = days.map((day) => ({ value: String(day.weekday), label: day.name }));
// A repeating rental is checked against the next eight weeks, today included.
const CHECKED_DAYS = 56;

export default function RentalForm({
  rental = undefined, recurring = undefined, initial = undefined, rows, renters, rates, rentals,
  recurringRentals, cancellations, today, coursesAdmin, onSave, onSaveRecurring, onCancelClass,
  onCancel,
}) {
  const saved = rental ?? recurring;
  const [repeats, setRepeats] = useState(Boolean(recurring));
  const [values, setValues] = useState(() => ({
    renterId: saved?.renterId ?? '',
    roomId: saved?.roomId ?? initial?.roomId ?? rows.rooms[0]?.id ?? '',
    date: rental?.date ?? initial?.date ?? '',
    startsAt: saved?.startsAt ?? initial?.startsAt ?? '',
    endsAt: saved?.endsAt ?? initial?.endsAt ?? '',
    rent: rental ? rental.rent.toFixed(2) : '',
    note: saved?.note ?? '',
    publicTitle: saved?.publicTitle ?? '',
    weekdays: (recurring?.weekdays ?? []).map(String),
    startsOn: recurring?.startsOn ?? '',
    endsOn: recurring?.endsOn ?? '',
    monthlyRent: recurring?.monthlyRent == null ? '' : recurring.monthlyRent.toFixed(2),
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
  const ready = room && hasTimes && !hoursProblem;

  // One date: what occupies it now, a cancelled date of a repeating rental being free.
  let clash = null;
  let clashDate = values.date;
  if (ready && !repeats && isIsoDate(values.date)) {
    const { sessions, timeSlots } = sessionsOnDates(rows, { dates: [values.date], days });
    clash = firstClash(
      values,
      occupancyOf({
        date: values.date,
        room,
        sessions,
        timeSlots,
        rentals: [...rentals, ...occurrencesOf(recurringRentals, cancellations, [values.date])],
      }),
      { ignoreId: rental?.id },
    );
  }
  // A repeating rental: its occurrences of the next eight weeks, no cancelled date making room.
  const weekdayNumbers = values.weekdays.map(Number);
  if (ready && repeats && isIsoDate(values.startsOn) && weekdayNumbers.length > 0) {
    const first = values.startsOn > today ? values.startsOn : today;
    let last = addDays(first, CHECKED_DAYS - 1);
    if (isIsoDate(values.endsOn) && values.endsOn < last) last = values.endsOn;
    const dates = [];
    for (let date = first; date <= last; date = addDays(date, 1)) {
      if (weekdayNumbers.includes(weekdayOf(date))) dates.push(date);
    }
    const { sessions, timeSlots } = sessionsOnDates(
      { ...rows, classCancellations: [] },
      { dates, days },
    );
    const others = recurringRentals.filter((other) => other.id !== recurring?.id);
    const taken = [...rentals, ...occurrencesOf(others, [], dates)];
    dates.some((date) => {
      clash = firstClash(
        values,
        occupancyOf({
          date, room, sessions, timeSlots, rentals: taken,
        }),
      );
      clashDate = date;
      return clash !== null;
    });
  }
  const blocked = hoursProblem || Boolean(clash);

  const className = (session) => copy.classNameOf(
    rows.genres.find((g) => g.id === session.genreId)?.name ?? session.genreId,
    session.level,
  );
  const clashText = () => {
    const text = clash.kind === 'rental'
      ? copy.clashWithRental(clash.source.renterName ?? '', clash.startsAt, clash.endsAt)
      : copy.clashWithClass(className(clash.source), clash.startsAt, clash.endsAt);
    return repeats ? copy.repeatClash(formatDateOnly(clashDate), text) : text;
  };

  const cancelClass = async (why) => {
    const slot = rows.cycleSlots.find((s) => s.id === clash.source.id.split(':')[0]);
    const cycle = rows.courseCycles.find((c) => c.id === slot?.cycle_id);
    const startsAt = slot?.starts_at.slice(0, 5);
    const { startsAt: from, endsAt: to } = clash;
    const day = formatDateOnly(values.date);
    const question = copy.confirmCancelClass(className(clash.source), day, from, to);
    // eslint-disable-next-line no-alert -- cancelling a class is serious, one native confirmation
    if (!window.confirm(question)) return;
    setBusy(true);
    const result = await onCancelClass({
      courseId: cycle?.course_id, date: values.date, startsAt, ...why,
    });
    setBusy(false);
    setMessage(result.ok ? null : copy.errorMessage(result.code, copy.CANCEL_ERRORS));
  };

  const validate = () => {
    if (!values.renterId) return copy.RENTER_REQUIRED;
    if (values.publicTitle.trim().length > 80) return copy.PUBLIC_TITLE_TOO_LONG;
    if (repeats) {
      if (weekdayNumbers.length === 0) return copy.DAYS_REQUIRED;
      if (!isIsoDate(values.startsOn)) return copy.DATE_INVALID;
      if (values.endsOn && !isIsoDate(values.endsOn)) return copy.DATE_INVALID;
      if (values.endsOn && values.endsOn < values.startsOn) return copy.UNTIL_BEFORE_START;
      if (!hasTimes || !ordered) return copy.TIMES_INVALID;
      if (values.monthlyRent.trim() && !(Number(values.monthlyRent) >= 0)) return copy.RENT_INVALID;
      return null;
    }
    if (!isIsoDate(values.date)) return copy.DATE_INVALID;
    if (!hasTimes || !ordered) return copy.TIMES_INVALID;
    if (!rent.trim() || !(Number(rent) >= 0)) return copy.RENT_INVALID;
    return null;
  };

  const fieldsToSave = () => {
    const common = {
      roomId: values.roomId,
      renterId: values.renterId,
      startsAt: values.startsAt,
      endsAt: values.endsAt,
      note: values.note.trim() || null,
      publicTitle: values.publicTitle.trim() || null,
    };
    if (!repeats) return { ...common, date: values.date, rent: Number(rent) };
    return {
      ...common,
      weekdays: [...weekdayNumbers].sort((a, b) => a - b),
      startsOn: values.startsOn,
      endsOn: values.endsOn || null,
      monthlyRent: values.monthlyRent.trim() ? Number(values.monthlyRent) : null,
    };
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate();
    setMessage(problem);
    if (problem) return;
    setBusy(true);
    const result = await (repeats ? onSaveRecurring : onSave)(fieldsToSave());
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
      {!saved && (
        <label className="rentals-form__switch text-md" htmlFor="rental-repeats">
          <input
            id="rental-repeats"
            type="checkbox"
            role="switch"
            checked={repeats}
            onChange={(event) => setRepeats(event.target.checked)}
          />
          {copy.REPEATS_LABEL}
        </label>
      )}
      {repeats ? (
        <>
          <ChipGroup
            legend={copy.DAYS_LEGEND}
            options={WEEKDAY_OPTIONS}
            value={values.weekdays}
            onChange={(weekdays) => setValues((previous) => ({ ...previous, weekdays }))}
          />
          <Field label={copy.FROM_LABEL}>
            {({ id, describedBy }) => (
              <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={values.startsOn} onChange={setField('startsOn')} />
            )}
          </Field>
          <Field label={copy.TO_LABEL} hint={copy.UNTIL_HINT}>
            {({ id, describedBy }) => (
              <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={values.endsOn} onChange={setField('endsOn')} />
            )}
          </Field>
        </>
      ) : (
        <Field label={copy.DATE_LABEL}>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={values.date} onChange={setField('date')} />
          )}
        </Field>
      )}
      <Field label={repeats ? copy.START_TIME_LABEL : copy.FROM_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} type="time" value={values.startsAt} onChange={setField('startsAt')} />
        )}
      </Field>
      <Field label={repeats ? copy.END_TIME_LABEL : copy.TO_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} type="time" value={values.endsAt} onChange={setField('endsAt')} />
        )}
      </Field>
      {hoursProblem && <p className="text-md rentals-form__note">{copy.OUTSIDE_HOURS}</p>}
      {clash && (
        <div className="rentals-form__clash">
          <p className="text-md">{clashText()}</p>
          {clash.kind === 'class' && !repeats && (
            <CancelClashingClass
              // Another class starts without the reason written for the previous one.
              key={`${clash.source.id}|${values.date}`}
              coursesAdmin={coursesAdmin}
              busy={busy}
              onCancelClass={cancelClass}
            />
          )}
        </div>
      )}
      {repeats ? (
        <Field label={copy.MONTHLY_RENT_LABEL} hint={copy.MONTHLY_RENT_HINT}>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} inputMode="decimal" value={values.monthlyRent} onChange={setField('monthlyRent')} />
          )}
        </Field>
      ) : (
        <>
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
        </>
      )}
      <Field label={copy.PUBLIC_TITLE_LABEL} hint={copy.PUBLIC_TITLE_HINT}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} value={values.publicTitle} onChange={setField('publicTitle')} />
        )}
      </Field>
      <Field label={copy.NOTE_LABEL}>
        {({ id, describedBy }) => (
          <textarea className="field__control" id={id} aria-describedby={describedBy} value={values.note} onChange={setField('note')} />
        )}
      </Field>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={busy || blocked}>
          {saved ? copy.SAVE : copy.CREATE_RENTAL}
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
  publicTitle: PropTypes.string,
});
const recurringShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  roomId: PropTypes.string.isRequired,
  renterId: PropTypes.string,
  weekdays: PropTypes.arrayOf(PropTypes.number).isRequired,
  startsAt: PropTypes.string.isRequired,
  endsAt: PropTypes.string.isRequired,
  startsOn: PropTypes.string.isRequired,
  endsOn: PropTypes.string,
  monthlyRent: PropTypes.number,
  note: PropTypes.string,
  publicTitle: PropTypes.string,
});

RentalForm.propTypes = {
  rental: rentalShape,
  recurring: recurringShape,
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
  recurringRentals: PropTypes.arrayOf(recurringShape).isRequired,
  cancellations: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  today: PropTypes.string.isRequired,
  coursesAdmin: PropTypes.shape({}).isRequired,
  onSave: PropTypes.func.isRequired,
  onSaveRecurring: PropTypes.func.isRequired,
  onCancelClass: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
