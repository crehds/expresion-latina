/**
 * The teachers screen (S9): the list in `position` order, create, edit and delete.
 * The catalog (teachers, genres, which teacher gives which genre, the courses) is
 * read with `loadCatalog`, and the account links with the admin adapter; every
 * save reads both again, so the list shows what the database holds. A teacher a
 * course uses is not deleted (the database restricts it too). Without the admin
 * adapter or the catalog reader it renders nothing.
 */
import { useCallback, useEffect, useState } from 'react';

import { toSlug } from '../domain/slug';
import useTeachersAdmin, { useCatalogReader } from '../composition/useTeachersAdmin';
import TeachersAdminForm from './TeachersAdminForm';
import {
  DELETE, EDIT, IN_USE, LOADING, LOAD_ERROR, NEW_TEACHER, NO_TEACHERS, RETRY, saveErrorMessage,
} from './teachersAdminCopy';

import './css/teachers-admin.css';

const byPosition = (a, b) => a.position - b.position;

export default function TeachersAdmin() {
  const admin = useTeachersAdmin();
  const catalogReader = useCatalogReader();
  const [state, setState] = useState({ phase: 'loading' });
  // null: no form; 'new'; or the id of the teacher being edited.
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const [catalog, links] = await Promise.all([
      catalogReader.loadCatalog(), admin.listAccountLinks(),
    ]);
    setState(catalog.ok && links.ok
      ? { phase: 'ready', catalog: catalog.data, links: links.data }
      : { phase: 'failed' });
  }, [admin, catalogReader]);

  useEffect(() => {
    if (admin && catalogReader) {
      load();
    }
  }, [admin, catalogReader, load]);

  if (!admin || !catalogReader) {
    return null;
  }
  if (state.phase === 'loading') {
    return <p className="text-md" role="status">{LOADING}</p>;
  }
  if (state.phase === 'failed') {
    return (
      <div className="teachers-admin">
        <p className="text-md teachers-admin__alert" role="alert">{LOAD_ERROR}</p>
        <button type="button" className="teachers-admin__button" onClick={() => { setState({ phase: 'loading' }); load(); }}>
          {RETRY}
        </button>
      </div>
    );
  }

  const { catalog, links } = state;
  const teachers = [...catalog.teachers].sort(byPosition);

  const saved = async () => { await load(); };

  const handleSave = async (input, genreIds) => {
    const isNew = editing === 'new';
    const id = isNew ? toSlug(input.name) : editing;
    const position = Math.max(0, ...teachers.map((teacher) => teacher.position)) + 1;
    const written = isNew
      ? await admin.create({ ...input, id, position })
      : await admin.updateProfile({ ...input, id });
    if (!written.ok) {
      return written;
    }
    const genres = await admin.replaceGenres(id, genreIds);
    await saved();
    if (genres.ok) {
      setEditing(null);
    } else {
      // The profile is saved; stay on the teacher so the genres can be saved again.
      setEditing(id);
    }
    return genres;
  };

  const handleDelete = async (teacher) => {
    setNotice('');
    if (catalog.courses.some((course) => course.teacher_id === teacher.id)) {
      setNotice(IN_USE);
      return;
    }
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(`¿Eliminar a ${teacher.name}?`)) {
      return;
    }
    const result = await admin.remove(teacher.id);
    if (result.ok) {
      await saved();
    } else {
      setNotice(saveErrorMessage(result.code));
    }
  };

  const teacher = teachers.find((row) => row.id === editing);

  return (
    <div className="teachers-admin">
      {editing === null && (
        <button type="button" className="teachers-admin__button" onClick={() => { setNotice(''); setEditing('new'); }}>
          {NEW_TEACHER}
        </button>
      )}
      {notice && <p className="text-md teachers-admin__alert" role="alert">{notice}</p>}
      {editing !== null && (
        <TeachersAdminForm
          // A new form for each teacher, so no value of the previous one stays.
          key={editing}
          teacher={teacher}
          teachers={teachers}
          genres={[...catalog.genres].sort(byPosition)}
          genreIds={catalog.teacherGenres
            .filter((row) => row.teacher_id === editing)
            .sort(byPosition)
            .map((row) => row.genre_id)}
          links={links}
          onLinksChanged={load}
          onSave={handleSave}
          onCancel={() => setEditing(null)}
        />
      )}
      {teachers.length === 0 && <p className="text-md">{NO_TEACHERS}</p>}
      <ul className="teachers-admin__list">
        {teachers.map((row) => (
          <li className="teachers-admin__item" key={row.id}>
            <span className="teachers-admin__name">{row.name}</span>
            <button
              type="button"
              className="teachers-admin__button"
              aria-label={`${EDIT} ${row.name}`}
              onClick={() => { setNotice(''); setEditing(row.id); }}
            >
              {EDIT}
            </button>
            <button
              type="button"
              className="teachers-admin__button"
              aria-label={`${DELETE} ${row.name}`}
              onClick={() => handleDelete(row)}
            >
              {DELETE}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
