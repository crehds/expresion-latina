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

import { Button, Card, Field } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import CourseForm, { initialValues, toFields, validateCourse } from './CourseForm';
import {
  COURSE_START, COURSE_START_HINT, DATA_TITLE, ERRORS, FIELD_RENT, FIELD_RENTER, NO_RENTER,
  RENT_HINT, RENT_NOT_SAVED, SAVE_CHANGES, SAVED, SAVING, errorMessage,
} from './coursesAdminCopy';

import './css/course-detail.css';

const toRent = (value) => (value === '' ? null : Number(value));

/**
 * `renters` (null when they could not be read, which hides the renter fields so
 * a save never clears the renter), `rentTerm` (the agreed monthly rent or null)
 * and `rentalsAdmin` (null without the rentals service) are the rented-course
 * part (odd/tasks/business-model-d2-rentals S4, A4).
 */
export default function CourseDetailEditor({
  course, genres, teachers, rooms, coursesAdmin, onSaved,
  renters = null, rentTerm = null, rentalsAdmin = null,
}) {
  const withRent = Boolean(rentalsAdmin && renters);
  const [renterId, setRenterId] = useState(course.renterId ?? '');
  const [rent, setRent] = useState(rentTerm === null ? '' : String(rentTerm));
  const [values, setValues] = useState(() => initialValues(course, rooms));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateCourse(values);
    if (withRent && renterId && rent !== '' && !(Number(rent) >= 0)) found.rent = true;
    setErrors(found);
    setFailure(null);
    setSaved(false);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const fields = toFields(values);
      if (withRent) fields.renterId = renterId || null;
      const result = await coursesAdmin.updateCourse(course.id, fields);
      if (result.ok) {
        // The agreed amount exists only for a rented course; write or remove it when it changes.
        const amount = renterId ? toRent(rent) : null;
        const rentResult = withRent && amount !== rentTerm
          ? await rentalsAdmin.saveRentTerms(course.id, amount)
          : { ok: true };
        // The course is stored either way: show what is stored.
        await onSaved();
        if (rentResult.ok) setSaved(true);
        else setFailure(`${RENT_NOT_SAVED} ${errorMessage(rentResult.code || RESULT_CODES.UNKNOWN)}`);
      } else {
        setFailure(errorMessage(result.code || RESULT_CODES.UNKNOWN));
      }
    } catch {
      setFailure(errorMessage(RESULT_CODES.UNKNOWN));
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
        {withRent && (
          <div className="course-form">
            <Field label={FIELD_RENTER}>
              {({ id, describedBy }) => (
                <select
                  id={id}
                  className="field__control"
                  aria-describedby={describedBy}
                  value={renterId}
                  onChange={(event) => setRenterId(event.target.value)}
                >
                  <option value="">{NO_RENTER}</option>
                  {renters.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              )}
            </Field>
            {renterId && (
              <Field label={FIELD_RENT} hint={RENT_HINT} error={errors.rent && ERRORS.rent}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    className="field__control"
                    aria-describedby={describedBy}
                    aria-invalid={invalid || undefined}
                    type="number"
                    step="0.01"
                    value={rent}
                    onChange={(event) => setRent(event.target.value)}
                  />
                )}
              </Field>
            )}
          </div>
        )}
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
    renterId: PropTypes.string,
    startsOn: PropTypes.string,
    cycles: PropTypes.arrayOf(PropTypes.shape({ startsOn: PropTypes.string })),
  }).isRequired,
  genres: namedList.isRequired,
  teachers: namedList.isRequired,
  rooms: namedList.isRequired,
  coursesAdmin: PropTypes.shape({ updateCourse: PropTypes.func }).isRequired,
  onSaved: PropTypes.func.isRequired,
  renters: namedList,
  rentTerm: PropTypes.number,
  rentalsAdmin: PropTypes.shape({ saveRentTerms: PropTypes.func }),
};
