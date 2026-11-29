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

function Field({
  label, error = undefined, children,
}) {
  const id = useId();
  return (
    <div className="teachers-admin-form__field">
      <label className="teachers-admin-form__label" htmlFor={id}>{label}</label>
      {children(id, error ? `${id}-error` : undefined)}
      {error && <p className="teachers-admin-form__error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

Field.propTypes = {
  label: PropTypes.string.isRequired,
  error: PropTypes.string,
  children: PropTypes.func.isRequired,
};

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
      {(id, errorId) => (
        <input
          id={id}
          className="teachers-admin-form__input"
          type={type}
          value={values[field]}
          onChange={set(field)}
          aria-invalid={errors[field] ? 'true' : undefined}
          aria-describedby={errorId}
        />
      )}
    </Field>
  );

  return (
    <div className="teachers-admin-form">
      <form onSubmit={handleSubmit} noValidate>
        {input('name', NAME_LABEL)}
        {input('shortName', SHORT_NAME_LABEL)}
        <Field label={BIO_LABEL} error={errors.bio}>
          {(id, errorId) => (
            <textarea
              id={id}
              className="teachers-admin-form__input"
              rows={5}
              value={values.bio}
              onChange={set('bio')}
              aria-invalid={errors.bio ? 'true' : undefined}
              aria-describedby={errorId}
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
              <label htmlFor={`${formId}-title-${index}`}>{ACHIEVEMENT_TITLE_LABEL}</label>
              <input
                id={`${formId}-title-${index}`}
                className="teachers-admin-form__input"
                value={row.title}
                onChange={(event) => setRow(index, 'title', event.target.value)}
              />
              <label htmlFor={`${formId}-year-${index}`}>{ACHIEVEMENT_YEAR_LABEL}</label>
              <input
                id={`${formId}-year-${index}`}
                className="teachers-admin-form__input"
                inputMode="numeric"
                value={row.year}
                onChange={(event) => setRow(index, 'year', event.target.value)}
              />
              <button
                type="button"
                className="teachers-admin-form__button"
                onClick={() => setValues((previous) => ({
                  ...previous, achievements: previous.achievements.filter((_, i) => i !== index),
                }))}
              >
                {REMOVE_ROW}
              </button>
            </div>
          ))}
          {errors.achievements && <p className="teachers-admin-form__error">{errors.achievements}</p>}
          <button
            type="button"
            className="teachers-admin-form__button"
            onClick={() => setValues((previous) => ({
              ...previous, achievements: [...previous.achievements, { title: '', year: '' }],
            }))}
          >
            {ADD_ACHIEVEMENT}
          </button>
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
          <button type="submit" className="teachers-admin-form__button teachers-admin-form__button--primary" disabled={saving}>
            {saving ? SAVING : SAVE}
          </button>
          <button type="button" className="teachers-admin-form__button" onClick={onCancel}>{CANCEL}</button>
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
