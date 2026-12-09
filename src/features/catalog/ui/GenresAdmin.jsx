/**
 * The genres of the academy (S2), kept by the administrator: a table in display
 * order, a panel to create or edit one, and a button to delete one that no course
 * uses. The id of a new genre comes from its name and is never edited. Duplicates
 * and use by a course are checked against the loaded catalog before writing; the
 * database stays the authority, and a refusal that slips through shows the
 * generic message. After every write the catalog is read again.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  AdminPage, Button, DataTable, RowActions, SlideOver,
} from '../../../components';
import useGenresAdmin from '../composition/useGenresAdmin';
import GenresAdminForm from './GenresAdminForm';
import * as copy from './genresAdminCopy';

export default function GenresAdmin() {
  const services = useGenresAdmin();
  const [catalog, setCatalog] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The panel keeps its target while it slides out: 'new' or the id of the genre edited.
  const [panel, setPanel] = useState({ open: false, target: 'new' });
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

  let body;
  if (loadFailed) {
    body = (
      <div>
        <p role="alert">{copy.LOAD_ERROR}</p>
        <Button onClick={load}>{copy.RETRY}</Button>
      </div>
    );
  } else if (!catalog) {
    body = <p>{copy.LOADING}</p>;
  }
  if (body) return <AdminPage title={copy.GENRES_TITLE}>{body}</AdminPage>;

  const genres = [...catalog.genres].sort((a, b) => a.position - b.position);
  const nextPosition = genres.length ? Math.max(...genres.map((g) => g.position)) + 1 : 0;
  const editing = genres.find((genre) => genre.id === panel.target);
  const open = (target) => { setMessage(null); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  // A write that worked reads the list again; one that did not says so.
  const write = async (call) => {
    setSaving(true);
    const result = await call();
    setSaving(false);
    if (result.ok) await load();
    return result;
  };

  const save = async (genre) => {
    const result = await write(() => (
      editing ? services.admin.update(genre) : services.admin.create(genre)
    ));
    if (result.ok) close();
    return result;
  };

  const remove = async (genre) => {
    if (catalog.courses.some((course) => course.genre_id === genre.id)) {
      setMessage(copy.IN_USE);
      return;
    }
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDelete(genre.name))) return;
    setMessage(null);
    const result = await write(() => services.admin.remove(genre.id));
    if (!result.ok) setMessage(copy.saveErrorMessage(result.code));
  };

  const columns = [
    { key: 'name', header: copy.NAME_HEADER },
    { key: 'kind', header: copy.KIND_HEADER, render: (genre) => copy.KIND_NAMES[genre.kind] },
    { key: 'position', header: copy.POSITION_HEADER },
    {
      key: 'courses',
      header: copy.COURSES_HEADER,
      render: (genre) => catalog.courses.filter((course) => course.genre_id === genre.id).length,
    },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (genre) => (
        <RowActions>
          <Button size="sm" disabled={saving} onClick={() => open(genre.id)} aria-label={`${copy.EDIT} ${genre.name}`}>{copy.EDIT}</Button>
          <Button size="sm" variant="danger" disabled={saving} onClick={() => remove(genre)} aria-label={`${copy.DELETE} ${genre.name}`}>{copy.DELETE}</Button>
        </RowActions>
      ),
    },
  ];

  return (
    <AdminPage
      title={copy.GENRES_TITLE}
      actions={<Button variant="primary" data-creates onClick={() => open('new')}>{copy.NEW_TITLE}</Button>}
    >
      {!panel.open && message && <p role="alert">{message}</p>}
      <DataTable
        caption={copy.CAPTION}
        columns={columns}
        rows={genres}
        rowKey={(genre) => genre.id}
        emptyMessage={copy.NO_GENRES}
      />
      <SlideOver
        open={panel.open}
        title={editing ? `${copy.EDIT} ${editing.name}` : copy.NEW_TITLE}
        onClose={close}
      >
        <GenresAdminForm
          // A new form for each genre, so no value of the previous one stays.
          key={panel.target}
          genre={editing}
          genres={genres}
          nextPosition={nextPosition}
          onSave={save}
          onCancel={close}
        />
      </SlideOver>
    </AdminPage>
  );
}
