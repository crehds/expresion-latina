/**
 * The editable sections of a teacher's page (S15): Datos, Géneros, Logros and Redes,
 * in one "Perfil" card saved together from its footer (odd/tasks/admin-polish S8).
 * `onSave(input, genreIds)` resolves to a result; a failure shows the fixed message
 * of its code. Nothing is sent until the fields pass `validateTeacher`.
 * The genres are chips: the order they are chosen in is the order they are saved in.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, Card, ChipGroup, Field,
} from '../../../components';
import { toTeacherInput, validateTeacher } from './TeachersAdminRules';
import {
  ACHIEVEMENTS_LABEL, ACHIEVEMENT_TITLE_LABEL, ACHIEVEMENT_YEAR_LABEL, ADD_ACHIEVEMENT, BIO_LABEL,
  BIRTH_DATE_LABEL, DATA_SECTION, FACEBOOK_LABEL, GENRES_HINT, GENRES_LABEL, INSTAGRAM_LABEL,
  NAME_LABEL, NETWORKS_SECTION, PROFILE_SECTION, REMOVE_ROW, SAVE, SAVED, SAVING, SHORT_NAME_LABEL,
  TIKTOK_LABEL, saveErrorMessage,
} from './teachersAdminCopy';

import './css/teacher-detail.css';

const text = (value) => value ?? '';

const initialValues = (teacher) => ({
  name: text(teacher.name),
  shortName: text(teacher.short_name),
  bio: text(teacher.bio),
  facebookUrl: text(teacher.facebook_url),
  instagramUrl: text(teacher.instagram_url),
  tiktokUrl: text(teacher.tiktok_url),
  birthDate: text(teacher.birth_date),
  achievements: (teacher.achievements ?? []).map((row) => ({
    title: row.title, year: row.year === null || row.year === undefined ? '' : String(row.year),
  })),
});

function Section({ title, children }) {
  return (
    <section className="teacher-detail__section">
      <h4 className="teacher-detail__section-title">{title}</h4>
      {children}
    </section>
  );
}

Section.propTypes = { title: PropTypes.string.isRequired, children: PropTypes.node.isRequired };

export default function TeacherDetailForm({
  teacher, teachers, genres, genreIds: initialGenreIds, onSave,
}) {
  const [values, setValues] = useState(() => initialValues(teacher));
  const [genreIds, setGenreIds] = useState(initialGenreIds);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState({ kind: '', text: '' });
  const [saving, setSaving] = useState(false);

  const setField = (field, value) => setValues((previous) => ({ ...previous, [field]: value }));
  const setRow = (index, field, value) => setValues((previous) => ({
    ...previous,
    achievements: previous.achievements.map(
      (row, i) => (i === index ? { ...row, [field]: value } : row),
    ),
  }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validateTeacher(values, teachers, teacher.id);
    setErrors(found);
    setMessage({ kind: '', text: '' });
    if (Object.keys(found).length > 0) {
      return;
    }
    setSaving(true);
    const result = await onSave(toTeacherInput(values), genreIds);
    setSaving(false);
    setMessage(result.ok
      ? { kind: 'status', text: SAVED }
      : { kind: 'alert', text: saveErrorMessage(result.code) });
  };

  const input = (field, label, type = 'text') => (
    <Field label={label} error={errors[field]}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          className="field__control"
          type={type}
          value={values[field]}
          onChange={(event) => setField(field, event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );

  return (
    <form className="teacher-detail__form" onSubmit={handleSubmit} noValidate>
      <Card
        title={PROFILE_SECTION}
        footer={(
          <>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? SAVING : SAVE}
            </Button>
            {message.text && (
              <p className="teachers-admin__alert" role={message.kind}>{message.text}</p>
            )}
          </>
        )}
      >
        <Section title={DATA_SECTION}>
          {input('name', NAME_LABEL)}
          {input('shortName', SHORT_NAME_LABEL)}
          {input('birthDate', BIRTH_DATE_LABEL)}
          <Field label={BIO_LABEL} error={errors.bio}>
            {({ id, describedBy, invalid }) => (
              <textarea
                id={id}
                className="field__control"
                rows={5}
                value={values.bio}
                onChange={(event) => setField('bio', event.target.value)}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
              />
            )}
          </Field>
        </Section>
        <div className="teacher-detail__section">
          <ChipGroup
            legend={GENRES_LABEL}
            hint={GENRES_HINT}
            options={genres.map((genre) => ({ value: genre.id, label: genre.name }))}
            value={genreIds}
            onChange={setGenreIds}
          />
        </div>
        <Section title={ACHIEVEMENTS_LABEL}>
          {values.achievements.map((row, index) => (
            // Rows have no id; they only move by index, so the index is their identity.
            // eslint-disable-next-line react/no-array-index-key
            <div className="teacher-detail__row" key={index}>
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
          {errors.achievements && <p className="teachers-admin__alert">{errors.achievements}</p>}
          <div>
            <Button
              size="sm"
              onClick={() => setValues((previous) => ({
                ...previous, achievements: [...previous.achievements, { title: '', year: '' }],
              }))}
            >
              {ADD_ACHIEVEMENT}
            </Button>
          </div>
        </Section>
        <Section title={NETWORKS_SECTION}>
          {input('facebookUrl', FACEBOOK_LABEL, 'url')}
          {input('instagramUrl', INSTAGRAM_LABEL, 'url')}
          {input('tiktokUrl', TIKTOK_LABEL, 'url')}
        </Section>
      </Card>
    </form>
  );
}

TeacherDetailForm.propTypes = {
  teacher: PropTypes.shape({ id: PropTypes.string.isRequired }).isRequired,
  teachers: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  genres: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired, name: PropTypes.string.isRequired,
  })).isRequired,
  genreIds: PropTypes.arrayOf(PropTypes.string).isRequired,
  onSave: PropTypes.func.isRequired,
};
