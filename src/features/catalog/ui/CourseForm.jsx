/**
 * The pieces of the course forms (S3, S6, S15), shared by the quick create in
 * the panel and the detail page: the data fields, one time range with weekday
 * chips, and the rules that say what can be saved. The forms own their state;
 * these are controlled.
 */
import PropTypes from 'prop-types';

import { days } from '../../../data';
import {
  Button, ChipGroup, Field,
} from '../../../components';
import { isIsoDate } from '../../../shared/limaCalendar';
import { slotGroupProblems } from '../domain/slotGroups';
import {
  CHOOSE, ERRORS, FIELD_ENDS_ON, FIELD_GENRE, FIELD_LEVEL, FIELD_NOTE, FIELD_PRICE, FIELD_ROOM,
  FIELD_STARTS_ON, FIELD_TEACHER, NO_TEACHER, REMOVE_RANGE, SLOT_DAYS, SLOT_ENDS, SLOT_PROBLEMS,
  SLOT_STARTS, weekOrder,
} from './coursesAdminCopy';

const text = (value) => (value === null || value === undefined ? '' : String(value));
const weekdays = [...days].sort((a, b) => weekOrder(a.weekday) - weekOrder(b.weekday));
const dayOptions = weekdays.map((d) => ({ value: String(d.weekday), label: d.shortName }));

export const blankGroup = () => ({ startsAt: '', endsAt: '', weekdays: [] });

export function initialValues(course, rooms, startsOn = '') {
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

/** The course fields to store, from the typed values. */
export function toFields(values) {
  return {
    genreId: values.genreId,
    teacherId: values.teacherId || null,
    roomId: values.roomId,
    level: values.level.trim() === '' ? null : values.level.trim(),
    note: values.note.trim() === '' ? null : values.note.trim(),
    monthlyPrice: values.monthlyPrice === '' ? null : Number(values.monthlyPrice),
    startsOn: values.startsOn,
    endsOn: values.endsOn || null,
  };
}

/** The errors of the typed values, by key of ERRORS; empty when they can be saved. */
export function validateCourse(values, groups) {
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
  if (groups.length === 0) errors.slots = true;
  return errors;
}

/** The problems of each group, by index: `{ 0: ['bad-range'], ... }`. */
export function groupErrors(groups) {
  const byIndex = {};
  slotGroupProblems(groups).forEach(({ index, problem }) => {
    byIndex[index] = [...(byIndex[index] ?? []), problem];
  });
  return byIndex;
}

const control = ({ id, describedBy, invalid }) => ({
  id, className: 'field__control', 'aria-describedby': describedBy, 'aria-invalid': invalid || undefined,
});

/**
 * The data fields. The essentials are always there; `full` adds the note, the
 * monthly price and the end date, and the room when there is more than one.
 */
export default function CourseForm({
  values, errors, onChange, genres, teachers, rooms, full = false,
}) {
  const set = (field) => (event) => onChange({ ...values, [field]: event.target.value });
  return (
    <div className="course-form">
      <Field label={FIELD_GENRE} error={errors.genre && ERRORS.genre}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <select {...control(props)} value={values.genreId} onChange={set('genreId')}>
            <option value="">{CHOOSE}</option>
            {genres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        )}
      </Field>
      <Field label={FIELD_TEACHER}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <select {...control(props)} value={values.teacherId} onChange={set('teacherId')}>
            <option value="">{NO_TEACHER}</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </Field>
      {(full || rooms.length > 1) && (
        <Field label={FIELD_ROOM} error={errors.room && ERRORS.room}>
          {(props) => (
            // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
            <select {...control(props)} value={values.roomId} onChange={set('roomId')}>
              <option value="">{CHOOSE}</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          )}
        </Field>
      )}
      <Field label={FIELD_LEVEL} error={errors.level && ERRORS.level}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(props)} type="text" value={values.level} onChange={set('level')} />
        )}
      </Field>
      {full && (
        <>
          <Field label={FIELD_NOTE} error={errors.note && ERRORS.note}>
            {(props) => (
              // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
              <input {...control(props)} type="text" value={values.note} onChange={set('note')} />
            )}
          </Field>
          <Field label={FIELD_PRICE} error={errors.price && ERRORS.price}>
            {(props) => (
              // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
              <input {...control(props)} type="number" step="0.01" value={values.monthlyPrice} onChange={set('monthlyPrice')} />
            )}
          </Field>
        </>
      )}
      <Field label={FIELD_STARTS_ON} error={errors.startsOn && ERRORS.startsOn}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(props)} type="date" value={values.startsOn} onChange={set('startsOn')} />
        )}
      </Field>
      {full && (
        <Field label={FIELD_ENDS_ON} error={errors.endsOn && ERRORS.endsOn}>
          {(props) => (
            // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
            <input {...control(props)} type="date" value={values.endsOn} onChange={set('endsOn')} />
          )}
        </Field>
      )}
    </div>
  );
}

const namedList = PropTypes.arrayOf(
  PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }),
);
const valuesShape = PropTypes.shape({
  genreId: PropTypes.string,
  teacherId: PropTypes.string,
  roomId: PropTypes.string,
  level: PropTypes.string,
  note: PropTypes.string,
  monthlyPrice: PropTypes.string,
  startsOn: PropTypes.string,
  endsOn: PropTypes.string,
});
const errorsShape = PropTypes.shape({
  genre: PropTypes.bool,
  room: PropTypes.bool,
  level: PropTypes.bool,
  note: PropTypes.bool,
  price: PropTypes.bool,
  startsOn: PropTypes.bool,
  endsOn: PropTypes.bool,
});

CourseForm.propTypes = {
  values: valuesShape.isRequired,
  errors: errorsShape.isRequired,
  onChange: PropTypes.func.isRequired,
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  rooms: namedList.isRequired,
  full: PropTypes.bool,
};

/** One time range: weekday chips, start, end and (when `onRemove` is given) remove. */
export function SlotRange({
  group, problems = [], onChange, onRemove = undefined,
}) {
  return (
    <div className="slot-range">
      <ChipGroup
        legend={SLOT_DAYS}
        size="sm"
        options={dayOptions}
        value={group.weekdays.map(String)}
        onChange={(next) => onChange({
          ...group,
          weekdays: next.map(Number).sort((a, b) => weekOrder(a) - weekOrder(b)),
        })}
      />
      <Field label={SLOT_STARTS}>
        {({ id }) => (
          <input
            id={id}
            className="field__control"
            type="time"
            value={group.startsAt}
            onChange={(event) => onChange({ ...group, startsAt: event.target.value })}
          />
        )}
      </Field>
      <Field label={SLOT_ENDS}>
        {({ id }) => (
          <input
            id={id}
            className="field__control"
            type="time"
            value={group.endsAt}
            onChange={(event) => onChange({ ...group, endsAt: event.target.value })}
          />
        )}
      </Field>
      {onRemove && <Button variant="ghost" size="sm" onClick={onRemove}>{REMOVE_RANGE}</Button>}
      {problems.map((p) => <p key={p} className="slot-range__error" role="alert">{SLOT_PROBLEMS[p]}</p>)}
    </div>
  );
}

SlotRange.propTypes = {
  group: PropTypes.shape({
    startsAt: PropTypes.string,
    endsAt: PropTypes.string,
    weekdays: PropTypes.arrayOf(PropTypes.number),
  }).isRequired,
  problems: PropTypes.arrayOf(PropTypes.string),
  onChange: PropTypes.func.isRequired,
  onRemove: PropTypes.func,
};
