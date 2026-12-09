/**
 * The teachers screen (S9, S15): the list in `position` order, a quick create in the
 * panel (it opens the new teacher's page), a link to each page, and delete. A teacher
 * a course uses is not deleted (the database restricts it too). Without the admin
 * adapter or the catalog reader it renders nothing.
 */
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import {
  AdminPage, Button, DataTable, RowActions, SlideOver,
} from '../../../components';
import { toSlug } from '../domain/slug';
import TeacherQuickCreate from './TeacherQuickCreate';
import useTeachersAdminData from './TeachersAdminData';
import {
  ACCOUNT_HEADER, ACTIONS_HEADER, BACK, CAPTION, DELETE, EDIT, GENRES_LABEL, IN_USE, LOADING,
  LOAD_ERROR, NAME_LABEL, NEW_TEACHER, NO, NO_TEACHERS, RETRY, SHORT_NAME_LABEL, TITLE, YES,
  saveErrorMessage,
} from './teachersAdminCopy';

import './css/teachers-admin.css';

const byPosition = (a, b) => a.position - b.position;

export default function TeachersAdmin() {
  const {
    admin, catalogReader, state, reload, retry,
  } = useTeachersAdminData();
  const navigate = useNavigate();
  const location = useLocation();
  const backState = { back: { to: location.pathname + location.search, label: BACK } };
  const [panelOpen, setPanelOpen] = useState(false);
  const [notice, setNotice] = useState('');

  if (!admin || !catalogReader) {
    return null;
  }
  if (state.phase !== 'ready') {
    return (
      <AdminPage title={TITLE}>
        {state.phase === 'loading' ? <p className="text-md" role="status">{LOADING}</p> : (
          <div>
            <p className="text-md teachers-admin__alert" role="alert">{LOAD_ERROR}</p>
            <Button onClick={retry}>{RETRY}</Button>
          </div>
        )}
      </AdminPage>
    );
  }

  const { catalog, links } = state;
  const teachers = [...catalog.teachers].sort(byPosition);

  const handleCreate = async (input) => {
    const id = toSlug(input.name);
    const position = Math.max(0, ...teachers.map((row) => row.position)) + 1;
    const created = await admin.create({ ...input, id, position });
    if (created.ok) {
      navigate(`/admin/teachers/${id}`, { state: backState });
    }
    return created;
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
      await reload();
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
    {
      key: 'name',
      header: NAME_LABEL,
      render: (row) => (
        <Link
          className="teachers-admin__name-link"
          to={`/admin/teachers/${row.id}`}
          state={backState}
        >
          {row.name}
        </Link>
      ),
    },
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
        <RowActions>
          <Button
            size="sm"
            onClick={() => navigate(`/admin/teachers/${row.id}`, { state: backState })}
            aria-label={`${EDIT} ${row.name}`}
          >
            {EDIT}
          </Button>
          <Button size="sm" variant="danger" onClick={() => handleDelete(row)} aria-label={`${DELETE} ${row.name}`}>{DELETE}</Button>
        </RowActions>
      ),
    },
  ];

  return (
    <AdminPage
      title={TITLE}
      actions={<Button variant="primary" data-creates onClick={() => { setNotice(''); setPanelOpen(true); }}>{NEW_TEACHER}</Button>}
    >
      {notice && <p className="text-md teachers-admin__alert" role="alert">{notice}</p>}
      <DataTable
        caption={CAPTION}
        columns={columns}
        rows={teachers}
        rowKey={(row) => row.id}
        emptyMessage={NO_TEACHERS}
      />
      <SlideOver open={panelOpen} title={NEW_TEACHER} onClose={() => setPanelOpen(false)}>
        <TeacherQuickCreate
          // A new form each time the panel opens, so no value of the previous one stays.
          key={String(panelOpen)}
          teachers={teachers}
          onCreate={handleCreate}
          onCancel={() => setPanelOpen(false)}
        />
      </SlideOver>
    </AdminPage>
  );
}
