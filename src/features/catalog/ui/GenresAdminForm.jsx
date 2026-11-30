/**
 * The form of one genre: create (the id comes from the name) or edit (the id never
 * changes). Checks the fields against the loaded genres before `onSave(genre)`,
 * which resolves to a result; a refusal shows the fixed message of its code.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { toSlug } from '../domain/slug';
import * as copy from './genresAdminCopy';

import './css/genres-admin.css';

const text = (value) => value ?? '';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function validate(values, genres, editing) {
  const name = values.name.trim();
  if (!name) return copy.NAME_REQUIRED;
  if (name.length > 120) return copy.NAME_TOO_LONG;
  if (!editing) {
    const id = toSlug(name);
    if (!id) return copy.NAME_NO_ID;
    if (genres.some((genre) => genre.id === id)) return copy.NAME_TAKEN;
  }
  if (values.description.length > 2000) return copy.DESCRIPTION_TOO_LONG;
  if (values.accentColor.trim().length > 32) return copy.COLOR_TOO_LONG;
  // Empty means the next free position, which only a new genre can leave to the form.
  if (!/^\d+$/.test(values.position.trim()) && (editing || values.position.trim())) return copy.POSITION_INVALID;
  return null;
}

export default function GenresAdminForm({
  genre = undefined, genres, nextPosition, onSave, onCancel,
}) {
  const [values, setValues] = useState(() => ({
    name: text(genre?.name),
    kind: genre?.kind ?? 'class',
    description: text(genre?.description),
    accentColor: text(genre?.accent_color),
    position: genre ? String(genre.position) : '',
  }));
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate(values, genres, Boolean(genre));
    setMessage(problem);
    if (problem) return;
    setSaving(true);
    const result = await onSave({
      id: genre?.id ?? toSlug(values.name.trim()),
      name: values.name.trim(),
      kind: values.kind,
      description: values.description,
      accentColor: values.accentColor.trim() || null,
      position: values.position.trim() ? Number(values.position) : nextPosition,
    });
    setSaving(false);
    if (!result.ok) setMessage(copy.saveErrorMessage(result.code));
  };

  return (
    <form className="genres-admin-form" noValidate onSubmit={submit}>
      {message && <p role="alert">{message}</p>}
      <Field label={copy.NAME_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} value={values.name} onChange={setField('name')} />
        )}
      </Field>
      <Field label={copy.KIND_LABEL}>
        {({ id, describedBy }) => (
          <select className="field__control" id={id} aria-describedby={describedBy} value={values.kind} onChange={setField('kind')}>
            <option value="class">{copy.KIND_NAMES.class}</option>
            <option value="rehearsal">{copy.KIND_NAMES.rehearsal}</option>
          </select>
        )}
      </Field>
      <Field label={copy.DESCRIPTION_LABEL}>
        {({ id, describedBy }) => (
          <textarea className="field__control" id={id} aria-describedby={describedBy} value={values.description} onChange={setField('description')} />
        )}
      </Field>
      <Field label={copy.COLOR_LABEL}>
        {({ id, describedBy }) => (
          <div className="genres-admin-form__color">
            {/* The picker only speaks #rrggbb; any other code keeps the text and shows black. */}
            <input
              className="genres-admin-form__swatch"
              type="color"
              aria-label={copy.COLOR_PICKER}
              value={HEX_COLOR.test(values.accentColor.trim()) ? values.accentColor.trim() : '#000000'}
              onChange={setField('accentColor')}
            />
            <input className="field__control" id={id} aria-describedby={describedBy} value={values.accentColor} onChange={setField('accentColor')} />
          </div>
        )}
      </Field>
      <Field label={copy.POSITION_LABEL}>
        {({ id, describedBy }) => (
          <input className="field__control" id={id} aria-describedby={describedBy} inputMode="numeric" placeholder={String(nextPosition)} value={values.position} onChange={setField('position')} />
        )}
      </Field>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>
          {genre ? copy.SAVE : copy.CREATE}
        </Button>
        <Button disabled={saving} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

GenresAdminForm.propTypes = {
  genre: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    kind: PropTypes.string.isRequired,
    description: PropTypes.string,
    accent_color: PropTypes.string,
    position: PropTypes.number.isRequired,
  }),
  genres: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  nextPosition: PropTypes.number.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
