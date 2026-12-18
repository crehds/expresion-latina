/**
 * The holidays the administrator keeps (S7): the table by date, a panel to add one
 * (a real date not already on the list, and a name) and buttons to rename or
 * delete one. The day is the key and is never edited. After every write the
 * catalog is read again; a refusal the checks missed shows the generic message.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  AdminPage, Button, DataTable, RowActions, SlideOver,
} from '../../../components';
import { formatDateOnly } from '../../../shared/dateOnly';
import useHolidaysAdmin from '../composition/useHolidaysAdmin';
import HolidaysAdminForm from './HolidaysAdminForm';
import * as copy from './holidaysAdminCopy';

export default function HolidaysAdmin() {
  const services = useHolidaysAdmin();
  const [holidays, setHolidays] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The panel keeps its target while it slides out: 'new' or the day being renamed.
  const [panel, setPanel] = useState({ open: false, target: 'new' });
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadCatalog = services?.loadCatalog;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const result = await loadCatalog();
    if (result.ok) {
      setHolidays([...result.data.holidays].sort((a, b) => a.day.localeCompare(b.day)));
    } else {
      setLoadFailed(true);
    }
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
  } else if (!holidays) {
    body = <p>{copy.LOADING}</p>;
  }
  if (body) return <AdminPage title={copy.HOLIDAYS_TITLE}>{body}</AdminPage>;

  const editing = holidays.find((holiday) => holiday.day === panel.target);
  const open = (target) => { setMessage(null); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  const write = async (call) => {
    setSaving(true);
    const result = await call();
    setSaving(false);
    if (result.ok) await load();
    return result;
  };

  const save = async ({ day, name }) => {
    const result = await write(() => (
      editing ? services.admin.rename(editing.day, name) : services.admin.add({ day, name })
    ));
    if (result.ok) close();
    return result;
  };

  const remove = async (holiday) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDelete(holiday.name))) return;
    setMessage(null);
    const result = await write(() => services.admin.remove(holiday.day));
    if (!result.ok) setMessage(copy.saveErrorMessage(result.code));
  };

  const columns = [
    { key: 'day', header: copy.DAY_HEADER, render: (holiday) => formatDateOnly(holiday.day) },
    { key: 'name', header: copy.NAME_HEADER },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (holiday) => (
        <RowActions>
          <Button size="sm" disabled={saving} onClick={() => open(holiday.day)} aria-label={`${copy.EDIT} ${holiday.name}`}>{copy.EDIT}</Button>
          <Button size="sm" variant="danger" disabled={saving} onClick={() => remove(holiday)} aria-label={`${copy.DELETE} ${holiday.name}`}>{copy.DELETE}</Button>
        </RowActions>
      ),
    },
  ];

  return (
    <AdminPage
      title={copy.HOLIDAYS_TITLE}
      actions={<Button variant="primary" data-creates onClick={() => open('new')}>{copy.NEW_TITLE}</Button>}
    >
      {!panel.open && message && <p role="alert">{message}</p>}
      <DataTable
        caption={copy.CAPTION}
        columns={columns}
        rows={holidays}
        rowKey={(holiday) => holiday.day}
        emptyMessage={copy.NO_HOLIDAYS}
      />
      <SlideOver
        open={panel.open}
        title={editing ? copy.EDIT_TITLE : copy.NEW_TITLE}
        onClose={close}
      >
        <HolidaysAdminForm
          // A new form for each holiday, so no value of the previous one stays.
          key={panel.target}
          holiday={editing}
          holidays={holidays}
          onSave={save}
          onCancel={close}
        />
      </SlideOver>
    </AdminPage>
  );
}
