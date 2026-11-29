/**
 * The editable part of the course detail page (S15): the "Datos" section and
 * the "Horarios" section, one row per time range with weekday chips, saved
 * together with one "Guardar cambios". The stored slots are one row per weekday;
 * `groupSlots` and `ungroupSlots` convert, and a saved row keeps the id of the
 * stored slot with the same weekday and start. The clash with another course in
 * the same room is a note, never a block.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';

import { days } from '../../../data';
import { Button } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { isIsoDate } from '../../../shared/limaCalendar';
import { slotClashes } from '../domain/slotClashes';
import { groupSlots, ungroupSlots } from '../domain/slotGroups';
import CourseForm, {
  SlotRange, blankGroup, groupErrors, initialValues, toFields, validateCourse,
} from './CourseForm';
import {
  ADD_RANGE, CLASH_WARNING, DATA_TITLE, ERRORS, SAVE_CHANGES, SAVED, SAVING, SLOTS_SECTION,
  clashText, errorMessage,
} from './coursesAdminCopy';

import './css/course-detail.css';

const dayName = (weekday) => days.find((d) => d.weekday === weekday)?.name ?? '';

export default function CourseDetailEditor({
  course, slots: stored, genres, teachers, rooms, courses, coursesAdmin, onSaved,
}) {
  const dataId = useId();
  const slotsId = useId();
  const [values, setValues] = useState(() => initialValues(course, rooms));
  const [groups, setGroups] = useState(() => groupSlots(stored));
  const [errors, setErrors] = useState({});
  const [problems, setProblems] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failureCode, setFailureCode] = useState(null);

  const setGroup = (index) => (next) => setGroups(
    (previous) => previous.map((g, i) => (i === index ? next : g)),
  );

  const typed = ungroupSlots(groups.filter((g) => g.startsAt && g.endsAt > g.startsAt));
  const clashes = isIsoDate(values.startsOn) ? slotClashes({
    id: course.id,
    roomId: values.roomId,
    startsOn: values.startsOn,
    endsOn: values.endsOn || null,
    slots: typed,
  }, courses) : [];
  const nameOf = (id) => courses.find((c) => c.id === id)?.name ?? id;

  const write = async () => {
    const result = await coursesAdmin.updateCourse(course.id, toFields(values));
    if (!result.ok) return result;
    const withIds = ungroupSlots(groups).map((slot) => {
      const existing = stored.find(
        (s) => s.weekday === slot.weekday && s.startsAt === slot.startsAt,
      );
      return existing ? { id: existing.id, ...slot } : slot;
    });
    return coursesAdmin.saveSlots(course.id, withIds);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateCourse(values, groups);
    const slotProblems = groupErrors(groups);
    setErrors(found);
    setProblems(slotProblems);
    setFailureCode(null);
    setSaved(false);
    if (Object.keys(found).length > 0 || Object.keys(slotProblems).length > 0) return;
    setSaving(true);
    try {
      const result = await write();
      // A partial save leaves earlier statements applied, so show what is stored.
      await onSaved();
      if (result.ok) setSaved(true);
      else setFailureCode(result.code || RESULT_CODES.UNKNOWN);
    } catch {
      setFailureCode(RESULT_CODES.UNKNOWN);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="course-detail__main" noValidate aria-label="Curso" onSubmit={handleSubmit}>
      <section className="course-detail__section" aria-labelledby={dataId}>
        <h3 className="heading-xs" id={dataId}>{DATA_TITLE}</h3>
        <CourseForm
          full
          values={values}
          errors={errors}
          onChange={setValues}
          genres={genres}
          teachers={teachers}
          rooms={rooms}
        />
      </section>
      <section className="course-detail__section" aria-labelledby={slotsId}>
        <h3 className="heading-xs" id={slotsId}>{SLOTS_SECTION}</h3>
        {groups.map((group, index) => (
          // eslint-disable-next-line react/no-array-index-key -- unsaved rows have no identity
          <div key={index} role="group" aria-label={`Rango ${index + 1}`}>
            <SlotRange
              group={group}
              problems={problems[index]}
              onChange={setGroup(index)}
              onRemove={() => setGroups((previous) => previous.filter((_, i) => i !== index))}
            />
          </div>
        ))}
        {errors.slots && <p className="courses-admin__alert" role="alert">{ERRORS.slots}</p>}
        <div>
          <Button size="sm" onClick={() => setGroups((previous) => [...previous, blankGroup()])}>
            {ADD_RANGE}
          </Button>
        </div>
        {clashes.length > 0 && (
          <div className="courses-admin__note">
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
      </section>
      {failureCode && <p className="courses-admin__alert" role="alert">{errorMessage(failureCode)}</p>}
      <div className="courses-admin__actions">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? SAVING : SAVE_CHANGES}
        </Button>
        {saved && <p className="course-detail__saved" role="status">{SAVED}</p>}
      </div>
    </form>
  );
}

const namedList = PropTypes.arrayOf(
  PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }),
);

CourseDetailEditor.propTypes = {
  course: PropTypes.shape({ id: PropTypes.string }).isRequired,
  slots: PropTypes.arrayOf(PropTypes.shape({ weekday: PropTypes.number })).isRequired,
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  rooms: namedList.isRequired,
  /** Every course `{ id, name, roomId, startsOn, endsOn, slots }`, for the clash note. */
  courses: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  coursesAdmin: PropTypes.shape({
    updateCourse: PropTypes.func, saveSlots: PropTypes.func,
  }).isRequired,
  onSaved: PropTypes.func.isRequired,
};
