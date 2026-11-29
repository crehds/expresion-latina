/**
 * The genres of the academy (S2), kept by the administrator: the list in display
 * order, a form to create or edit one, and a button to delete one that no course
 * uses. The id of a new genre comes from its name and is never edited. Duplicates
 * and use by a course are checked against the loaded catalog before writing; the
 * database stays the authority, and a refusal that slips through shows the
 * generic message. After every write the catalog is read again.
 */
import {
  useCallback, useEffect, useId, useState,
} from 'react';

import { toSlug } from '../domain/slug';
import useGenresAdmin from '../composition/useGenresAdmin';
import * as copy from './genresAdminCopy';

import './css/genres-admin.css';

const EMPTY = {
  name: '', kind: 'class', description: '', accentColor: '', position: '',
};

function validate(values, genres, editingId) {
  const name = values.name.trim();
  if (!name) return copy.NAME_REQUIRED;
  if (name.length > 120) return copy.NAME_TOO_LONG;
  if (!editingId) {
    const id = toSlug(name);
    if (!id) return copy.NAME_NO_ID;
    if (genres.some((genre) => genre.id === id)) return copy.NAME_TAKEN;
  }
  if (values.description.length > 2000) return copy.DESCRIPTION_TOO_LONG;
  if (values.accentColor.trim().length > 32) return copy.COLOR_TOO_LONG;
  // Empty means the next free position, which only a new genre can leave to the form.
  if (!/^\d+$/.test(values.position.trim()) && (editingId || values.position.trim())) return copy.POSITION_INVALID;
  return null;
}

export default function GenresAdmin() {
  const formId = useId();
  const services = useGenresAdmin();
  const [catalog, setCatalog] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [values, setValues] = useState(EMPTY);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadCatalog = services?.loadCatalog;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const result = await loadCatalog();
    if (result.ok) setCatalog(result.data);
    else setLoadFailed(true);
  }, [loadCatalog]);

  useEffect(() => {
    if (loadCatalog) load();
  }, [loadCatalog, load]);

  if (!services) return null;
  if (loadFailed) {
    return (
      <div>
        <p role="alert">{copy.LOAD_ERROR}</p>
        <button type="button" onClick={load}>{copy.RETRY}</button>
      </div>
    );
  }
  if (!catalog) return <p>{copy.LOADING}</p>;

  const genres = [...catalog.genres].sort((a, b) => a.position - b.position);
  const nextPosition = genres.length ? Math.max(...genres.map((g) => g.position)) + 1 : 0;
  const setField = (field) => (event) => setValues((previous) => ({
    ...previous, [field]: event.target.value,
  }));
  const reset = () => {
    setEditingId(null);
    setValues(EMPTY);
    setMessage(null);
  };

  // A write that worked reads the list again; one that did not says so.
  const write = async (call) => {
    setSaving(true);
    const result = await call();
    setSaving(false);
    if (!result.ok) {
      setMessage(copy.saveErrorMessage(result.code));
      return false;
    }
    await load();
    return true;
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate(values, genres, editingId);
    setMessage(problem);
    if (problem) return;
    const genre = {
      id: editingId ?? toSlug(values.name.trim()),
      name: values.name.trim(),
      kind: values.kind,
      description: values.description,
      accentColor: values.accentColor.trim() || null,
      position: values.position.trim() ? Number(values.position) : nextPosition,
    };
    const save = editingId ? services.admin.update : services.admin.create;
    const saved = await write(() => save(genre));
    if (saved) reset();
  };

  const edit = (genre) => {
    setEditingId(genre.id);
    setMessage(null);
    setValues({
      name: genre.name,
      kind: genre.kind,
      description: genre.description,
      accentColor: genre.accent_color ?? '',
      position: String(genre.position),
    });
  };

  const remove = async (genre) => {
    if (catalog.courses.some((course) => course.genre_id === genre.id)) {
      setMessage(copy.IN_USE);
      return;
    }
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDelete(genre.name))) return;
    setMessage(null);
    if (await write(() => services.admin.remove(genre.id)) && editingId === genre.id) reset();
  };

  return (
    <div className="genres-admin">
      {message && <p className="genres-admin__alert" role="alert">{message}</p>}
      {genres.length === 0 ? <p>{copy.NO_GENRES}</p> : (
        <ul className="genres-admin__list">
          {genres.map((genre) => (
            <li key={genre.id} className="genres-admin__item">
              <span>{genre.name}</span>
              <span>{copy.KIND_NAMES[genre.kind]}</span>
              <button type="button" disabled={saving} onClick={() => edit(genre)} aria-label={`${copy.EDIT} ${genre.name}`}>{copy.EDIT}</button>
              <button type="button" disabled={saving} onClick={() => remove(genre)} aria-label={`${copy.DELETE} ${genre.name}`}>{copy.DELETE}</button>
            </li>
          ))}
        </ul>
      )}
      <form className="genres-admin__form" noValidate aria-label={editingId ? copy.EDIT_TITLE : copy.NEW_TITLE} onSubmit={submit}>
        <h3 className="heading-xs">{editingId ? copy.EDIT_TITLE : copy.NEW_TITLE}</h3>
        <label htmlFor={`${formId}-1`} className="genres-admin__label">
          {copy.NAME_LABEL}
          <input id={`${formId}-1`} className="genres-admin__input" value={values.name} onChange={setField('name')} />
        </label>
        <label htmlFor={`${formId}-2`} className="genres-admin__label">
          {copy.KIND_LABEL}
          <select id={`${formId}-2`} className="genres-admin__input" value={values.kind} onChange={setField('kind')}>
            <option value="class">{copy.KIND_NAMES.class}</option>
            <option value="rehearsal">{copy.KIND_NAMES.rehearsal}</option>
          </select>
        </label>
        <label htmlFor={`${formId}-3`} className="genres-admin__label">
          {copy.DESCRIPTION_LABEL}
          <textarea id={`${formId}-3`} className="genres-admin__input" value={values.description} onChange={setField('description')} />
        </label>
        <label htmlFor={`${formId}-4`} className="genres-admin__label">
          {copy.COLOR_LABEL}
          <input id={`${formId}-4`} className="genres-admin__input" value={values.accentColor} onChange={setField('accentColor')} />
        </label>
        <label htmlFor={`${formId}-5`} className="genres-admin__label">
          {copy.POSITION_LABEL}
          <input id={`${formId}-5`} className="genres-admin__input" inputMode="numeric" placeholder={String(nextPosition)} value={values.position} onChange={setField('position')} />
        </label>
        <div className="genres-admin__actions">
          <button type="submit" className="genres-admin__primary" disabled={saving}>
            {editingId ? copy.SAVE : copy.CREATE}
          </button>
          {editingId && <button type="button" disabled={saving} onClick={reset}>{copy.CANCEL}</button>}
        </div>
      </form>
    </div>
  );
}
