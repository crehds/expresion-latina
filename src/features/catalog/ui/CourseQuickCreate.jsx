/**
 * The panel that starts a course with the essentials (S15): genre, teacher,
 * level, start date and one time range with weekday chips. "Crear y abrir"
 * creates it and the screen opens its detail page for the rest. `prefill`
 * (`{ startsOn, slots: [{ weekday, startsAt, endsAt }] }`) comes from a click on
 * the calendar. `onSubmit({ fields, slots })` resolves to a result; a failure
 * shows the fixed message of its code and the values stay as typed.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { groupSlots, ungroupSlots } from '../domain/slotGroups';
import CourseForm, {
  SlotRange, blankGroup, groupErrors, initialValues, toFields, validateCourse,
} from './CourseForm';
import {
  CANCEL, CREATE_AND_OPEN, SAVING, errorMessage,
} from './coursesAdminCopy';

import './css/courses-admin.css';

export default function CourseQuickCreate({
  genres, teachers, rooms, prefill = undefined, onSubmit, onCancel,
}) {
  const [values, setValues] = useState(() => initialValues(undefined, rooms, prefill?.startsOn));
  const [group, setGroup] = useState(() => groupSlots(prefill?.slots ?? [])[0] ?? blankGroup());
  const [errors, setErrors] = useState({});
  const [problems, setProblems] = useState({});
  const [saving, setSaving] = useState(false);
  const [failureCode, setFailureCode] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateCourse(values, [group]);
    const slotProblems = groupErrors([group]);
    setErrors(found);
    setProblems(slotProblems);
    setFailureCode(null);
    if (Object.keys(found).length > 0 || Object.keys(slotProblems).length > 0) return;
    setSaving(true);
    try {
      const result = await onSubmit({ fields: toFields(values), slots: ungroupSlots([group]) });
      if (!result.ok) setFailureCode(result.code || RESULT_CODES.UNKNOWN);
    } catch {
      setFailureCode(RESULT_CODES.UNKNOWN);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="course-quick-create" noValidate aria-label="Nuevo curso" onSubmit={handleSubmit}>
      {failureCode && <p className="courses-admin__alert" role="alert">{errorMessage(failureCode)}</p>}
      <CourseForm
        values={values}
        errors={errors}
        onChange={setValues}
        genres={genres}
        teachers={teachers}
        rooms={rooms}
      />
      <SlotRange group={group} problems={problems[0]} onChange={setGroup} />
      <div className="courses-admin__actions">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? SAVING : CREATE_AND_OPEN}
        </Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </div>
    </form>
  );
}

const namedList = PropTypes.arrayOf(
  PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }),
);

CourseQuickCreate.propTypes = {
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  rooms: namedList.isRequired,
  prefill: PropTypes.shape({
    startsOn: PropTypes.string,
    slots: PropTypes.arrayOf(PropTypes.shape({ weekday: PropTypes.number })),
  }),
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
