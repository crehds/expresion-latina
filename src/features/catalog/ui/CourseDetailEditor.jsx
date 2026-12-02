/**
 * The editable identity of a course on its detail page (S15;
 * odd/tasks/course-cycles S1, S5, D5): genre, teacher, room, level, note, the
 * optional course end and the full-course price, saved with one "Guardar
 * cambios" in the card's footer. The schedule belongs to the cycles and is
 * edited there (D6); the course start is shown, never edited: it is the first
 * cycle's start (odd/tasks/admin-polish S2).
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Card } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import CourseForm, { initialValues, toFields, validateCourse } from './CourseForm';
import {
  COURSE_START, COURSE_START_HINT, DATA_TITLE, SAVE_CHANGES, SAVED, SAVING, failureMessage,
} from './coursesAdminCopy';

import './css/course-detail.css';

export default function CourseDetailEditor({
  course, genres, teachers, rooms, coursesAdmin, onSaved, onLocked,
}) {
  const [values, setValues] = useState(() => initialValues(course, rooms));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateCourse(values);
    setErrors(found);
    setFailure(null);
    setSaved(false);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const result = await coursesAdmin.updateCourse(course.id, toFields(values));
      if (result.ok) {
        await onSaved();
        setSaved(true);
      } else {
        if (result.detail) onLocked(result.detail);
        setFailure(failureMessage({ ...result, code: result.code || RESULT_CODES.UNKNOWN }));
      }
    } catch {
      setFailure(failureMessage({ code: RESULT_CODES.UNKNOWN }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="course-detail__main" noValidate aria-label="Curso" onSubmit={handleSubmit}>
      <Card
        title={DATA_TITLE}
        footer={(
          <>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? SAVING : SAVE_CHANGES}
            </Button>
            {saved && <p className="course-detail__saved" role="status">{SAVED}</p>}
          </>
        )}
      >
        <div className="course-detail__start">
          <dl>
            <dt>{COURSE_START}</dt>
            <dd>{formatDateOnlyOrNull(course.cycles[0]?.startsOn ?? course.startsOn)}</dd>
          </dl>
          <p className="field__hint">{COURSE_START_HINT}</p>
        </div>
        <CourseForm
          full
          priced
          values={values}
          errors={errors}
          onChange={setValues}
          genres={genres}
          teachers={teachers}
          rooms={rooms}
        />
        {failure && <p className="courses-admin__alert" role="alert">{failure}</p>}
      </Card>
    </form>
  );
}

const namedList = PropTypes.arrayOf(
  PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }),
);

CourseDetailEditor.propTypes = {
  course: PropTypes.shape({
    id: PropTypes.string,
    startsOn: PropTypes.string,
    cycles: PropTypes.arrayOf(PropTypes.shape({ startsOn: PropTypes.string })),
  }).isRequired,
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  rooms: namedList.isRequired,
  coursesAdmin: PropTypes.shape({ updateCourse: PropTypes.func }).isRequired,
  onSaved: PropTypes.func.isRequired,
  /** Called with the lock counts when the database refuses the save as in use. */
  onLocked: PropTypes.func.isRequired,
};
