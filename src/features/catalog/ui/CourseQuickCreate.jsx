/**
 * The panel that starts a course with its identity and its first cycle (S15;
 * odd/tasks/course-cycles S1, S3, S5, D4): genre, teacher, level, optional
 * course end, then the cycle's start, optional end, monthly price and one time
 * range with weekday chips. The cycle end follows the start (`firstCycle`) until
 * the admin changes it. The full-course price is asked only when
 * `asksCoursePrice`; otherwise a course with an end costs its monthly price and
 * one without an end has none. "Crear y abrir" creates it and the screen opens
 * its detail page. `prefill` (`{ startsOn, slots: [{ weekday, startsAt, endsAt }] }`)
 * comes from a click on the calendar. `onSubmit({ fields, cycle })` resolves to
 * a result; a failure shows the fixed message of its code and the values stay
 * as typed.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOverActions } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { isIsoDate } from '../../../shared/limaCalendar';
import { firstCycle } from '../domain/cycles';
import { asksCoursePrice } from '../domain/monthRows';
import { groupSlots, ungroupSlots } from '../domain/slotGroups';
import CourseForm, {
  CycleFields, SlotRange, blankGroup, cycleValues, groupErrors, initialValues, toCycle, toFields,
  validateCourse, validateCycle,
} from './CourseForm';
import {
  CANCEL, CREATE_AND_OPEN, SAVING, errorMessage,
} from './coursesAdminCopy';

import './css/courses-admin.css';

const proposedEnd = (startsOn) => (isIsoDate(startsOn) ? firstCycle(startsOn).endsOn : '');

export default function CourseQuickCreate({
  genres, teachers, rooms, prefill = undefined, onSubmit, onCancel,
}) {
  const [values, setValues] = useState(() => initialValues(undefined, rooms));
  const [cycle, setCycle] = useState(() => {
    const startsOn = prefill?.startsOn ?? '';
    return { ...cycleValues(), startsOn, endsOn: proposedEnd(startsOn) };
  });
  const [group, setGroup] = useState(() => groupSlots(prefill?.slots ?? [])[0] ?? blankGroup());
  const [errors, setErrors] = useState({});
  const [cycleErrors, setCycleErrors] = useState({});
  const [problems, setProblems] = useState({});
  const [saving, setSaving] = useState(false);
  const [failureCode, setFailureCode] = useState(null);

  // The end keeps following the start while it still holds the proposal.
  const changeCycle = (next) => setCycle((previous) => (
    next.startsOn !== previous.startsOn && previous.endsOn === proposedEnd(previous.startsOn)
      ? { ...next, endsOn: proposedEnd(next.startsOn) }
      : next
  ));

  // asksCoursePrice reads the cycle's months, so it needs two real, ordered dates.
  const datesOk = isIsoDate(cycle.startsOn) && isIsoDate(cycle.endsOn)
    && cycle.endsOn >= cycle.startsOn;
  const asks = datesOk && asksCoursePrice({
    courseEndsOn: values.endsOn,
    firstCycle: { startsOn: cycle.startsOn, endsOn: cycle.endsOn, slots: [] },
  });
  const course = { ...values, startsOn: cycle.startsOn, coursePrice: asks ? values.coursePrice : '' };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateCourse(course);
    const foundInCycle = validateCycle(cycle, [group]);
    const slotProblems = groupErrors([group]);
    setErrors(found);
    setCycleErrors(foundInCycle);
    setProblems(slotProblems);
    setFailureCode(null);
    if ([found, foundInCycle, slotProblems].some((e) => Object.keys(e).length > 0)) return;
    const fields = toFields(course);
    const first = toCycle(cycle);
    // S5: unless asked, a course with an end costs what its monthly price says.
    if (!asks) fields.coursePrice = fields.endsOn ? first.monthlyPrice : null;
    setSaving(true);
    try {
      const result = await onSubmit({ fields, cycle: { ...first, slots: ungroupSlots([group]) } });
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
        priced={asks}
      />
      <CycleFields values={cycle} errors={cycleErrors} onChange={changeCycle} />
      <SlotRange group={group} problems={problems[0]} onChange={setGroup} />
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? SAVING : CREATE_AND_OPEN}
        </Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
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
