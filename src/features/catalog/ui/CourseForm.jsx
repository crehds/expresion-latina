/**
 * The pieces of the course forms (S3, S6, S15; odd/tasks/course-cycles S1-S5),
 * shared by the quick create in the panel, the detail page and the cycle form:
 * the identity fields of a course, the fields of a cycle, one time range with
 * weekday chips, and the rules that say what can be saved. The forms own their
 * state; these are controlled.
 */
import PropTypes from 'prop-types';

import { days } from '../../../data';
import {
  Button, ChipGroup, Field,
} from '../../../components';
import { isIsoDate } from '../../../shared/limaCalendar';
import { slotGroupProblems } from '../domain/slotGroups';
import {
  CHOOSE, CYCLE_ENDS, CYCLE_STARTS, ERRORS, FIELD_COURSE_PRICE, FIELD_ENDS_ON, FIELD_GENRE,
  FIELD_LEVEL, FIELD_NOTE, FIELD_PRICE, FIELD_ROOM, FIELD_TEACHER, NO_TEACHER, REMOVE_RANGE,
  SLOT_DAYS, SLOT_ENDS, SLOT_PROBLEMS, SLOT_STARTS, weekOrder,
} from './coursesAdminCopy';

const text = (value) => (value === null || value === undefined ? '' : String(value));
const weekdays = [...days].sort((a, b) => weekOrder(a.weekday) - weekOrder(b.weekday));
const dayOptions = weekdays.map((d) => ({ value: String(d.weekday), label: d.shortName }));

const toPrice = (value) => (value === '' ? null : Number(value));
const isNegative = (value) => value !== '' && !(Number(value) >= 0);
// An end that is typed but is no date, or falls before the start.
const isBadEnd = (startsOn, endsOn) => endsOn !== '' && !(isIsoDate(endsOn) && endsOn >= startsOn);

export const blankGroup = () => ({ startsAt: '', endsAt: '', weekdays: [] });

/** The typed identity of a course; its stored start stays to check the end against. */
export function initialValues(course, rooms) {
  return {
    genreId: course?.genreId ?? '',
    teacherId: course?.teacherId ?? '',
    roomId: course?.roomId ?? (rooms.length === 1 ? rooms[0].id : ''),
    level: text(course?.level),
    note: text(course?.note),
    coursePrice: text(course?.coursePrice),
    startsOn: text(course?.startsOn),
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
    coursePrice: toPrice(values.coursePrice),
    startsOn: values.startsOn,
    endsOn: values.endsOn || null,
  };
}

/** The errors of the typed identity, by key of ERRORS; empty when it can be saved. */
export function validateCourse(values) {
  const errors = {};
  if (!values.genreId) errors.genre = true;
  if (!values.roomId) errors.room = true;
  if (isBadEnd(values.startsOn, values.endsOn)) errors.endsOn = true;
  if (values.level.trim().length > 60) errors.level = true;
  if (values.note.length > 200) errors.note = true;
  if (isNegative(values.coursePrice)) errors.coursePrice = true;
  return errors;
}

/** The typed values of a cycle `{ startsOn, endsOn, monthlyPrice }`. */
export function cycleValues(cycle) {
  return {
    startsOn: text(cycle?.startsOn),
    endsOn: text(cycle?.endsOn),
    monthlyPrice: text(cycle?.monthlyPrice),
  };
}

/** The cycle fields to store; an empty end leaves the cycle open. */
export function toCycle(values) {
  return {
    startsOn: values.startsOn,
    endsOn: values.endsOn || null,
    monthlyPrice: toPrice(values.monthlyPrice),
  };
}

/** The errors of a typed cycle and its time ranges, by key of ERRORS. */
export function validateCycle(values, groups) {
  const errors = {};
  if (!isIsoDate(values.startsOn)) errors.startsOn = true;
  else if (isBadEnd(values.startsOn, values.endsOn)) errors.endsOn = true;
  if (isNegative(values.monthlyPrice)) errors.price = true;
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
 * The identity fields of a course. `full` adds the note, and the room even when
 * there is only one; `priced` adds the full-course price.
 */
export default function CourseForm({
  values, errors, onChange, genres, teachers, rooms, full = false, priced = false,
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
        <Field label={FIELD_NOTE} error={errors.note && ERRORS.note}>
          {(props) => (
            // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
            <input {...control(props)} type="text" value={values.note} onChange={set('note')} />
          )}
        </Field>
      )}
      <Field label={FIELD_ENDS_ON} error={errors.endsOn && ERRORS.endsOn}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(props)} type="date" value={values.endsOn} onChange={set('endsOn')} />
        )}
      </Field>
      {priced && (
        <Field label={FIELD_COURSE_PRICE} error={errors.coursePrice && ERRORS.coursePrice}>
          {(props) => (
            // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
            <input {...control(props)} type="number" step="0.01" value={values.coursePrice} onChange={set('coursePrice')} />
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
  coursePrice: PropTypes.string,
  endsOn: PropTypes.string,
});
const errorsShape = PropTypes.shape({
  genre: PropTypes.bool,
  room: PropTypes.bool,
  level: PropTypes.bool,
  note: PropTypes.bool,
  coursePrice: PropTypes.bool,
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
  priced: PropTypes.bool,
};

/** The start, the optional end and the monthly price of a cycle. */
export function CycleFields({ values, errors, onChange }) {
  const set = (field) => (event) => onChange({ ...values, [field]: event.target.value });
  return (
    <div className="course-form">
      <Field label={CYCLE_STARTS} error={errors.startsOn && ERRORS.startsOn}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(props)} type="date" value={values.startsOn} onChange={set('startsOn')} />
        )}
      </Field>
      <Field label={CYCLE_ENDS} error={errors.endsOn && ERRORS.endsOn}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(props)} type="date" value={values.endsOn} onChange={set('endsOn')} />
        )}
      </Field>
      <Field label={FIELD_PRICE} error={errors.price && ERRORS.price}>
        {(props) => (
          // eslint-disable-next-line react/jsx-props-no-spreading -- shared control attributes
          <input {...control(props)} type="number" step="0.01" value={values.monthlyPrice} onChange={set('monthlyPrice')} />
        )}
      </Field>
    </div>
  );
}

CycleFields.propTypes = {
  values: PropTypes.shape({
    startsOn: PropTypes.string, endsOn: PropTypes.string, monthlyPrice: PropTypes.string,
  }).isRequired,
  errors: PropTypes.shape({
    startsOn: PropTypes.bool, endsOn: PropTypes.bool, price: PropTypes.bool,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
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
