/**
 * The teachers screen (S9): the list in `position` order, create, edit and delete.
 * The catalog (teachers, genres, which teacher gives which genre, the courses) is
 * read with `loadCatalog`, and the account links with the admin adapter; every
 * save reads both again, so the list shows what the database holds. A teacher a
 * course uses is not deleted (the database restricts it too). Without the admin
 * adapter or the catalog reader it renders nothing.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  AdminPage, Button, DataTable, SlideOver,
} from '../../../components';
import { toSlug } from '../domain/slug';
import useTeachersAdmin, { useCatalogReader } from '../composition/useTeachersAdmin';
import TeachersAdminForm from './TeachersAdminForm';
import {
  ACCOUNT_HEADER, ACTIONS_HEADER, CAPTION, DELETE, EDIT, GENRES_LABEL, IN_USE, LOADING,
  LOAD_ERROR, NAME_LABEL, NEW_TEACHER, NO, NO_TEACHERS, RETRY, SHORT_NAME_LABEL, TITLE, YES,
  saveErrorMessage,
} from './teachersAdminCopy';

import './css/teachers-admin.css';

const byPosition = (a, b) => a.position - b.position;

export default function TeachersAdmin() {
  const admin = useTeachersAdmin();
  const catalogReader = useCatalogReader();
  const [state, setState] = useState({ phase: 'loading' });
  // The panel keeps its target while it slides out: 'new' or the id of the teacher edited.
  const [panel, setPanel] = useState({ open: false, target: 'new' });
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
  if (state.phase !== 'ready') {
    return (
      <AdminPage title={TITLE}>
        {state.phase === 'loading' ? <p className="text-md" role="status">{LOADING}</p> : (
          <div>
            <p className="text-md teachers-admin__alert" role="alert">{LOAD_ERROR}</p>
            <Button onClick={() => { setState({ phase: 'loading' }); load(); }}>{RETRY}</Button>
          </div>
        )}
      </AdminPage>
    );
  }

  const { catalog, links } = state;
  const teachers = [...catalog.teachers].sort(byPosition);
  const teacher = teachers.find((row) => row.id === panel.target);
  const open = (target) => { setNotice(''); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  const handleSave = async (input, genreIds) => {
    const isNew = panel.target === 'new';
    const id = isNew ? toSlug(input.name) : panel.target;
    const position = Math.max(0, ...teachers.map((row) => row.position)) + 1;
    const written = isNew
      ? await admin.create({ ...input, id, position })
      : await admin.updateProfile({ ...input, id });
    if (!written.ok) {
      return written;
    }
    const genres = await admin.replaceGenres(id, genreIds);
    await load();
    if (genres.ok) {
      close();
    } else {
      // The profile is saved; stay on the teacher so the genres can be saved again.
      setPanel({ open: true, target: id });
    }
    return genres;
  };

  const handleDelete = async (row) => {
    setNotice('');
    if (catalog.courses.some((course) => course.teacher_id === row.id)) {
      setNotice(IN_USE);
      return;
    }
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(`¿Eliminar a ${row.name}?`)) {
      return;
    }
    const result = await admin.remove(row.id);
    if (result.ok) {
      await load();
    } else {
      setNotice(saveErrorMessage(result.code));
    }
  };

  const genreNames = (row) => catalog.teacherGenres
    .filter((link) => link.teacher_id === row.id)
    .sort(byPosition)
    .map((link) => catalog.genres.find((genre) => genre.id === link.genre_id)?.name)
    .filter(Boolean)
    .join(', ');

  const columns = [
    { key: 'name', header: NAME_LABEL },
    { key: 'short_name', header: SHORT_NAME_LABEL },
    { key: 'genres', header: GENRES_LABEL, render: genreNames },
    {
      key: 'account',
      header: ACCOUNT_HEADER,
      render: (row) => (links.some((link) => link.teacherId === row.id) ? YES : NO),
    },
    {
      key: 'actions',
      header: ACTIONS_HEADER,
      align: 'end',
      render: (row) => (
        <>
          <Button size="sm" onClick={() => open(row.id)} aria-label={`${EDIT} ${row.name}`}>{EDIT}</Button>
          {' '}
          <Button size="sm" variant="danger" onClick={() => handleDelete(row)} aria-label={`${DELETE} ${row.name}`}>{DELETE}</Button>
        </>
      ),
    },
  ];

  return (
    <AdminPage
      title={TITLE}
      actions={<Button variant="primary" onClick={() => open('new')}>{NEW_TEACHER}</Button>}
    >
      {notice && <p className="text-md teachers-admin__alert" role="alert">{notice}</p>}
      <DataTable
        caption={CAPTION}
        columns={columns}
        rows={teachers}
        rowKey={(row) => row.id}
        emptyMessage={NO_TEACHERS}
      />
      <SlideOver
        open={panel.open}
        title={teacher ? `${EDIT} ${teacher.name}` : NEW_TEACHER}
        onClose={close}
      >
        <TeachersAdminForm
          // A new form for each teacher, so no value of the previous one stays.
          key={panel.target}
          teacher={teacher}
          teachers={teachers}
          genres={[...catalog.genres].sort(byPosition)}
          genreIds={catalog.teacherGenres
            .filter((row) => row.teacher_id === panel.target)
            .sort(byPosition)
            .map((row) => row.genre_id)}
          links={links}
          onLinksChanged={load}
          onSave={handleSave}
          onCancel={close}
        />
      </SlideOver>
    </AdminPage>
  );
}
