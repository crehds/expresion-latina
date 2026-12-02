/**
 * The form of a package (S6): a name, two or more courses, and a price per month for all of them
 * in a full plan. Every error shows at once (S13).
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../../components';
import { days } from '../../../../data';
import { summarizeSlots } from '../../../catalog/ui/coursesAdminCopy';
import { formatSoles } from '../subscriptionsCopy';
import {
  CANCEL, NO_CHOSEN, PACKAGE_FIELDS, PRICE_HINT, SAVE_EDIT, SAVE_NEW, chosenLine, errorMessage,
  packageErrors,
} from './adminCopy';

export default function PackageForm({
  initial = undefined, courses, priceOf, onSave, onCancel,
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(initial ? String(initial.monthlyPrice) : '');
  const [courseIds, setCourseIds] = useState(initial?.courseIds ?? []);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [saving, setSaving] = useState(false);

  const toggle = (id) => setCourseIds((previous) => (
    previous.includes(id) ? previous.filter((c) => c !== id) : [...previous, id]
  ));
  const apart = courseIds.reduce((total, id) => total + (priceOf(id) ?? 0), 0);

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    const found = packageErrors({ name, courseIds, price });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    const result = await onSave({
      ...(initial ? { id: initial.id } : {}),
      name: name.trim(),
      monthlyPrice: Number(String(price).replace(',', '.')),
      courseIds,
    });
    setSaving(false);
    if (!result.ok) setFailure(errorMessage(result.code));
  };

  return (
    <form className="admin-packages__form" noValidate aria-label="Paquete" onSubmit={submit}>
      <Field label={PACKAGE_FIELDS.name} error={errors.name}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            className="field__control"
            value={name}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <fieldset
        className="admin-packages__courses"
        aria-describedby={errors.courses ? 'package-courses-error' : undefined}
      >
        <legend className="field__label">{PACKAGE_FIELDS.courses}</legend>
        {courses.map((course) => {
          const slots = course.cycles[course.cycles.length - 1]?.slots ?? [];
          const priced = priceOf(course.id);
          return (
            <label
              key={course.id}
              className="admin-packages__course"
              htmlFor={`package-course-${course.id}`}
            >
              <input
                id={`package-course-${course.id}`}
                type="checkbox"
                checked={courseIds.includes(course.id)}
                onChange={() => toggle(course.id)}
              />
              <span className="admin-packages__course-text">
                <span className="admin-packages__name">{course.name}</span>
                <span className="field__hint">
                  {[summarizeSlots(slots, days), priced === null ? null : formatSoles(priced)]
                    .filter(Boolean).join(' · ')}
                </span>
              </span>
            </label>
          );
        })}
        <p className="field__hint">{courseIds.length === 0 ? NO_CHOSEN : chosenLine(courseIds.length, apart)}</p>
        {errors.courses && <p className="field__error" id="package-courses-error" role="alert">{errors.courses}</p>}
      </fieldset>
      <Field label={PACKAGE_FIELDS.price} hint={PRICE_HINT} error={errors.price}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            className="field__control"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={price}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            onChange={(event) => setPrice(event.target.value)}
          />
        )}
      </Field>
      {failure && <p className="admin-packages__alert" role="alert">{failure}</p>}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{initial ? SAVE_EDIT : SAVE_NEW}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

PackageForm.propTypes = {
  initial: PropTypes.shape({
    id: PropTypes.string,
    name: PropTypes.string,
    monthlyPrice: PropTypes.number,
    courseIds: PropTypes.arrayOf(PropTypes.string),
  }),
  courses: PropTypes.arrayOf(
    PropTypes.shape({ id: PropTypes.string, name: PropTypes.string }),
  ).isRequired,
  priceOf: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
