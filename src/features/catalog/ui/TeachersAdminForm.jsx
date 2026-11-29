/**
 * The form of one teacher: the profile, the achievements as rows, the genres as
 * checkboxes (the order they are ticked in is the order they are saved in) and,
 * for a teacher that already exists, the account link. `onSave(input, genreIds)`
 * resolves to a result; a failure shows the fixed message of its code. Nothing is
 * sent until the fields pass `validateTeacher`. The id comes from the name when
 * a teacher is created and never changes afterwards.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';

import { Button, Field } from '../../../components';
import TeacherAccountLink from './TeacherAccountLink';
import { toTeacherInput, validateTeacher } from './TeachersAdminRules';
import {
  ACHIEVEMENTS_LABEL, ACHIEVEMENT_TITLE_LABEL, ACHIEVEMENT_YEAR_LABEL, ADD_ACHIEVEMENT, BIO_LABEL,
  BIRTH_DATE_LABEL, CANCEL, FACEBOOK_LABEL, GENRES_LABEL, INSTAGRAM_LABEL, NAME_LABEL, REMOVE_ROW,
  SAVE, SAVING, SHORT_NAME_LABEL, TIKTOK_LABEL, saveErrorMessage,
} from './teachersAdminCopy';

import './css/teachers-admin-form.css';

const text = (value) => value ?? '';

const initialValues = (teacher) => ({
  name: text(teacher?.name),
  shortName: text(teacher?.short_name),
  bio: text(teacher?.bio),
  facebookUrl: text(teacher?.facebook_url),
  instagramUrl: text(teacher?.instagram_url),
  tiktokUrl: text(teacher?.tiktok_url),
  birthDate: text(teacher?.birth_date),
  achievements: (teacher?.achievements ?? []).map((row) => ({
    title: row.title, year: row.year === null || row.year === undefined ? '' : String(row.year),
  })),
});

export default function TeachersAdminForm({
  teacher = undefined, teachers, genres, genreIds: initialGenreIds, links, onLinksChanged,
  onSave, onCancel,
}) {
  const [values, setValues] = useState(() => initialValues(teacher));
  const [genreIds, setGenreIds] = useState(initialGenreIds);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);

  const formId = useId();
  const set = (field) => (event) => setValues(
    (previous) => ({ ...previous, [field]: event.target.value }),
  );
  const setRow = (index, field, value) => setValues((previous) => ({
    ...previous,
    achievements: previous.achievements.map(
      (row, i) => (i === index ? { ...row, [field]: value } : row),
    ),
  }));
  const toggleGenre = (id) => setGenreIds((previous) => (
    previous.includes(id) ? previous.filter((genreId) => genreId !== id) : [...previous, id]
  ));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validateTeacher(values, teachers, teacher?.id);
    setErrors(found);
    setFailure('');
    if (Object.keys(found).length > 0) {
      return;
    }
    setSaving(true);
    const result = await onSave(toTeacherInput(values), genreIds);
    setSaving(false);
    if (!result.ok) {
      setFailure(saveErrorMessage(result.code));
    }
  };

  const input = (field, label, type = 'text') => (
    <Field label={label} error={errors[field]}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          className="field__control"
          type={type}
          value={values[field]}
          onChange={set(field)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );

  return (
    <div className="teachers-admin-form">
      <form className="teachers-admin-form__form" onSubmit={handleSubmit} noValidate>
        {input('name', NAME_LABEL)}
        {input('shortName', SHORT_NAME_LABEL)}
        <Field label={BIO_LABEL} error={errors.bio}>
          {({ id, describedBy, invalid }) => (
            <textarea
              id={id}
              className="field__control"
              rows={5}
              value={values.bio}
              onChange={set('bio')}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        {input('facebookUrl', FACEBOOK_LABEL, 'url')}
        {input('instagramUrl', INSTAGRAM_LABEL, 'url')}
        {input('tiktokUrl', TIKTOK_LABEL, 'url')}
        {input('birthDate', BIRTH_DATE_LABEL)}
        <fieldset className="teachers-admin-form__group">
          <legend>{ACHIEVEMENTS_LABEL}</legend>
          {values.achievements.map((row, index) => (
            // Rows have no id; they only move by index, so the index is their identity.
            // eslint-disable-next-line react/no-array-index-key
            <div className="teachers-admin-form__row" key={index}>
              <Field label={ACHIEVEMENT_TITLE_LABEL}>
                {({ id, describedBy }) => (
                  <input
                    id={id}
                    className="field__control"
                    aria-describedby={describedBy}
                    value={row.title}
                    onChange={(event) => setRow(index, 'title', event.target.value)}
                  />
                )}
              </Field>
              <Field label={ACHIEVEMENT_YEAR_LABEL}>
                {({ id, describedBy }) => (
                  <input
                    id={id}
                    className="field__control"
                    aria-describedby={describedBy}
                    inputMode="numeric"
                    value={row.year}
                    onChange={(event) => setRow(index, 'year', event.target.value)}
                  />
                )}
              </Field>
              <Button
                size="sm"
                onClick={() => setValues((previous) => ({
                  ...previous, achievements: previous.achievements.filter((_, i) => i !== index),
                }))}
              >
                {REMOVE_ROW}
              </Button>
            </div>
          ))}
          {errors.achievements && <p className="teachers-admin-form__error">{errors.achievements}</p>}
          <Button
            size="sm"
            onClick={() => setValues((previous) => ({
              ...previous, achievements: [...previous.achievements, { title: '', year: '' }],
            }))}
          >
            {ADD_ACHIEVEMENT}
          </Button>
        </fieldset>
        <fieldset className="teachers-admin-form__group">
          <legend>{GENRES_LABEL}</legend>
          {genres.map((genre) => (
            <div className="teachers-admin-form__check" key={genre.id}>
              <input
                id={`${formId}-genre-${genre.id}`}
                type="checkbox"
                checked={genreIds.includes(genre.id)}
                onChange={() => toggleGenre(genre.id)}
              />
              <label htmlFor={`${formId}-genre-${genre.id}`}>{genre.name}</label>
            </div>
          ))}
        </fieldset>
        {failure && <p className="teachers-admin-form__error" role="alert">{failure}</p>}
        <div className="teachers-admin-form__actions">
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? SAVING : SAVE}
          </Button>
          <Button onClick={onCancel}>{CANCEL}</Button>
        </div>
      </form>
      {teacher && (
        <TeacherAccountLink teacherId={teacher.id} links={links} onChanged={onLinksChanged} />
      )}
    </div>
  );
}

TeachersAdminForm.propTypes = {
  teacher: PropTypes.shape({ id: PropTypes.string.isRequired }),
  teachers: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  genres: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired, name: PropTypes.string.isRequired,
  })).isRequired,
  genreIds: PropTypes.arrayOf(PropTypes.string).isRequired,
  links: PropTypes.arrayOf(PropTypes.shape({
    teacherId: PropTypes.string.isRequired, profileId: PropTypes.string.isRequired,
  })).isRequired,
  onLinksChanged: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
