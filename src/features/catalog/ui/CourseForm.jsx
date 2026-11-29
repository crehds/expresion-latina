/**
 * Create or edit one course with its weekly slots (S3, S6, S8). The form checks
 * the fields itself (the database re-checks them) and warns, without blocking,
 * when a slot clashes with another course in the same room (`slotClashes`).
 * `onSubmit({ fields, slots })` resolves to a result; a failure shows the fixed
 * message of its code and the values stay as typed.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { days } from '../../../data';
import { Button, Field } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { isIsoDate } from '../../../shared/limaCalendar';
import { slotClashes } from '../domain/slotClashes';
import {
  ADD_SLOT, CANCEL, CHOOSE, CLASH_WARNING, ERRORS, FIELD_ENDS_ON, FIELD_GENRE, FIELD_LEVEL,
  FIELD_NOTE, FIELD_PRICE, FIELD_ROOM, FIELD_STARTS_ON, FIELD_TEACHER, NO_TEACHER, REMOVE_SLOT,
  SAVE, SAVING, SLOT_ENDS, SLOT_STARTS, SLOT_WEEKDAY, SLOTS_TITLE, clashText, errorMessage,
  weekOrder,
} from './coursesAdminCopy';

import './css/courses-admin.css';

const weekdays = [...days].sort((a, b) => weekOrder(a.weekday) - weekOrder(b.weekday));
const cut = (time) => time.slice(0, 5);
const text = (value) => (value === null || value === undefined ? '' : String(value));

function initialValues(course, rooms, startsOn) {
  return {
    genreId: course?.genreId ?? '',
    teacherId: course?.teacherId ?? '',
    roomId: course?.roomId ?? (rooms.length === 1 ? rooms[0].id : ''),
    level: text(course?.level),
    note: text(course?.note),
    monthlyPrice: text(course?.monthlyPrice),
    startsOn: text(course?.startsOn ?? startsOn),
    endsOn: text(course?.endsOn),
  };
}

const blankSlot = () => ({ weekday: '1', startsAt: '', endsAt: '' });

/** The errors of a form, by key of ERRORS; empty when it can be saved. */
export function validateCourse(values, slots) {
  const errors = {};
  if (!values.genreId) errors.genre = true;
  if (!values.roomId) errors.room = true;
  if (!isIsoDate(values.startsOn)) {
    errors.startsOn = true;
  } else if (values.endsOn && !(isIsoDate(values.endsOn) && values.endsOn >= values.startsOn)) {
    errors.endsOn = true;
  }
  if (values.level.trim().length > 60) errors.level = true;
  if (values.note.length > 200) errors.note = true;
  if (values.monthlyPrice !== '' && !(Number(values.monthlyPrice) >= 0)) errors.price = true;
  if (slots.length === 0) errors.slots = true;
  else if (slots.some((s) => !s.startsAt || !s.endsAt || s.endsAt <= s.startsAt)) {
    errors.slotTimes = true;
  } else if (new Set(slots.map((s) => `${s.weekday}|${s.startsAt}`)).size !== slots.length) errors.slotRepeated = true;
  return errors;
}

export default function CourseForm({
  course = undefined, slots: storedSlots = [], startsOn = '', genres, teachers, rooms, courses, onSubmit, onCancel,
}) {
  const [values, setValues] = useState(() => initialValues(course, rooms, startsOn));
  const [slots, setSlots] = useState(() => storedSlots.map((s) => ({
    id: s.id, weekday: String(s.weekday), startsAt: cut(s.startsAt), endsAt: cut(s.endsAt),
  })));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [failureCode, setFailureCode] = useState(null);

  const set = (field) => (event) => setValues(
    (previous) => ({ ...previous, [field]: event.target.value }),
  );
  const setSlot = (index, field) => (event) => setSlots((previous) => previous.map(
    (s, i) => (i === index ? { ...s, [field]: event.target.value } : s),
  ));

  const typedSlots = slots
    .filter((s) => s.startsAt && s.endsAt && s.endsAt > s.startsAt)
    .map((s) => ({ weekday: Number(s.weekday), startsAt: s.startsAt, endsAt: s.endsAt }));
  const clashes = isIsoDate(values.startsOn) ? slotClashes({
    id: course?.id,
    roomId: values.roomId,
    startsOn: values.startsOn,
    endsOn: values.endsOn || null,
    slots: typedSlots,
  }, courses) : [];

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateCourse(values, slots);
    setErrors(found);
    setFailureCode(null);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const result = await onSubmit({
        fields: {
          genreId: values.genreId,
          teacherId: values.teacherId || null,
          roomId: values.roomId,
          level: values.level.trim() === '' ? null : values.level.trim(),
          note: values.note.trim() === '' ? null : values.note.trim(),
          monthlyPrice: values.monthlyPrice === '' ? null : Number(values.monthlyPrice),
          startsOn: values.startsOn,
          endsOn: values.endsOn || null,
        },
        slots: slots.map((s) => ({
          ...(s.id ? { id: s.id } : {}),
          weekday: Number(s.weekday),
          startsAt: s.startsAt,
          endsAt: s.endsAt,
        })),
      });
      if (!result.ok) setFailureCode(result.code || RESULT_CODES.UNKNOWN);
    } catch {
      setFailureCode(RESULT_CODES.UNKNOWN);
    } finally {
      setSaving(false);
    }
  };

  const nameOf = (id) => {
    const found = courses.find((c) => c.id === id);
    return found?.name ?? id;
  };
  const dayName = (weekday) => days.find((d) => d.weekday === weekday)?.name ?? '';

  const control = (id, describedBy, invalid) => ({
    id, className: 'field__control', 'aria-describedby': describedBy, 'aria-invalid': invalid || undefined,
  });

  return (
    <form className="course-form" noValidate aria-label={course ? 'Editar curso' : 'Nuevo curso'} onSubmit={handleSubmit}>
      {failureCode && <p className="course-form__alert" role="alert">{errorMessage(failureCode)}</p>}
      <Field label={FIELD_GENRE} error={errors.genre && ERRORS.genre}>
        {({ id, describedBy, invalid }) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <select {...control(id, describedBy, invalid)} value={values.genreId} onChange={set('genreId')}>
            <option value="">{CHOOSE}</option>
            {genres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        )}
      </Field>
      <Field label={FIELD_TEACHER}>
        {({ id }) => (
          <select id={id} className="field__control" value={values.teacherId} onChange={set('teacherId')}>
            <option value="">{NO_TEACHER}</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </Field>
      <Field label={FIELD_ROOM} error={errors.room && ERRORS.room}>
        {({ id, describedBy, invalid }) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <select {...control(id, describedBy, invalid)} value={values.roomId} onChange={set('roomId')}>
            <option value="">{CHOOSE}</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
      </Field>
      <Field label={FIELD_LEVEL} error={errors.level && ERRORS.level}>
        {({ id, describedBy, invalid }) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(id, describedBy, invalid)} type="text" value={values.level} onChange={set('level')} />
        )}
      </Field>
      <Field label={FIELD_NOTE} error={errors.note && ERRORS.note}>
        {({ id, describedBy, invalid }) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(id, describedBy, invalid)} type="text" value={values.note} onChange={set('note')} />
        )}
      </Field>
      <Field label={FIELD_PRICE} error={errors.price && ERRORS.price}>
        {({ id, describedBy, invalid }) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(id, describedBy, invalid)} type="number" step="0.01" value={values.monthlyPrice} onChange={set('monthlyPrice')} />
        )}
      </Field>
      <div className="course-form__dates">
        <Field label={FIELD_STARTS_ON} error={errors.startsOn && ERRORS.startsOn}>
          {({ id, describedBy, invalid }) => (
            // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
            <input {...control(id, describedBy, invalid)} type="date" value={values.startsOn} onChange={set('startsOn')} />
          )}
        </Field>
        <Field label={FIELD_ENDS_ON} error={errors.endsOn && ERRORS.endsOn}>
          {({ id, describedBy, invalid }) => (
            // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
            <input {...control(id, describedBy, invalid)} type="date" value={values.endsOn} onChange={set('endsOn')} />
          )}
        </Field>
      </div>
      <fieldset className="course-form__slots">
        <legend className="course-form__legend">{SLOTS_TITLE}</legend>
        {slots.map((slot, index) => (
          // eslint-disable-next-line react/no-array-index-key -- unsaved rows have no identity
          <div className="course-form__slot" key={index} role="group" aria-label={`Horario ${index + 1}`}>
            <Field label={SLOT_WEEKDAY}>
              {({ id }) => (
                <select id={id} className="field__control" value={slot.weekday} onChange={setSlot(index, 'weekday')}>
                  {weekdays.map((d) => <option key={d.id} value={d.weekday}>{d.name}</option>)}
                </select>
              )}
            </Field>
            <Field label={SLOT_STARTS}>
              {({ id }) => <input id={id} className="field__control" type="time" value={slot.startsAt} onChange={setSlot(index, 'startsAt')} />}
            </Field>
            <Field label={SLOT_ENDS}>
              {({ id }) => <input id={id} className="field__control" type="time" value={slot.endsAt} onChange={setSlot(index, 'endsAt')} />}
            </Field>
            <Button variant="ghost" size="sm" onClick={() => setSlots((previous) => previous.filter((_, i) => i !== index))}>
              {REMOVE_SLOT}
            </Button>
          </div>
        ))}
        {['slots', 'slotTimes', 'slotRepeated'].filter((key) => errors[key]).map((key) => (
          <p key={key} className="course-form__error" role="alert">{ERRORS[key]}</p>
        ))}
        <Button size="sm" onClick={() => setSlots((previous) => [...previous, blankSlot()])}>
          {ADD_SLOT}
        </Button>
      </fieldset>
      {clashes.length > 0 && (
        <div className="course-form__warning" role="status">
          <p>{CLASH_WARNING}</p>
          <ul>
            {clashes.map((c) => (
              <li key={`${c.courseId}-${c.weekday}-${c.startsAt}`}>
                {clashText(nameOf(c.courseId), dayName(c.weekday), c.startsAt, c.endsAt)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="course-form__actions">
        <Button type="submit" variant="primary" disabled={saving}>{saving ? SAVING : SAVE}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </div>
    </form>
  );
}

const namedList = PropTypes.arrayOf(
  PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }),
);

const slotShape = PropTypes.shape({
  id: PropTypes.string,
  weekday: PropTypes.number,
  startsAt: PropTypes.string,
  endsAt: PropTypes.string,
});

CourseForm.propTypes = {
  course: PropTypes.shape({ id: PropTypes.string }),
  slots: PropTypes.arrayOf(slotShape),
  /** ISO date that prefills the start of a new course. */
  startsOn: PropTypes.string,
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  rooms: namedList.isRequired,
  /** The courses `{ id, name, roomId, startsOn, endsOn, slots }`, for the clash warning. */
  courses: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
