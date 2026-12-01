/**
 * The renters the administrator writes down (S5): a table with their contact
 * data, a panel to create or edit one, and a button to delete one that has no
 * rentals. The contact data appears here and in the rental form only. After
 * every write the list is read again.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  AdminPage, Button, DataTable, RowActions, SlideOver,
} from '../../../components';
import useRentalsAdmin from '../composition/useRentalsAdmin';
import RenterForm from './RenterForm';
import * as copy from './rentalsAdminCopy';

export default function RentersAdmin() {
  const admin = useRentalsAdmin();
  const [renters, setRenters] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The panel keeps its target while it slides out: 'new' or the id of the renter edited.
  const [panel, setPanel] = useState({ open: false, target: 'new' });
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const listRenters = admin?.listRenters;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const result = await listRenters();
    if (result.ok) setRenters(result.data);
    else setLoadFailed(true);
  }, [listRenters]);

  useEffect(() => {
    if (listRenters) load();
  }, [listRenters, load]);

  if (!admin) return null;
  if (loadFailed || !renters) {
    return (
      <AdminPage title={copy.RENTERS_TITLE}>
        {loadFailed ? (
          <div>
            <p role="alert">{copy.RENTERS_LOAD_ERROR}</p>
            <Button onClick={load}>{copy.RETRY}</Button>
          </div>
        ) : <p>{copy.LOADING}</p>}
      </AdminPage>
    );
  }

  const editing = renters.find((renter) => renter.id === panel.target);
  const open = (target) => { setMessage(null); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  const write = async (call) => {
    setSaving(true);
    const result = await call();
    setSaving(false);
    if (result.ok) await load();
    return result;
  };

  const save = async (fields) => {
    const result = await write(() => (
      editing ? admin.updateRenter(editing.id, fields) : admin.createRenter(fields)
    ));
    if (result.ok) close();
    return result;
  };

  const remove = async (renter) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDeleteRenter(renter.name))) return;
    setMessage(null);
    const result = await write(() => admin.removeRenter(renter.id));
    if (!result.ok) setMessage(copy.errorMessage(result.code, copy.RENTER_ERRORS));
  };

  const columns = [
    { key: 'name', header: copy.NAME_HEADER },
    { key: 'phone', header: copy.PHONE_HEADER },
    { key: 'email', header: copy.EMAIL_HEADER },
    { key: 'note', header: copy.NOTE_HEADER },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (renter) => (
        <RowActions>
          <Button size="sm" disabled={saving} onClick={() => open(renter.id)} aria-label={`${copy.EDIT} ${renter.name}`}>{copy.EDIT}</Button>
          <Button size="sm" variant="danger" disabled={saving} onClick={() => remove(renter)} aria-label={`${copy.DELETE} ${renter.name}`}>{copy.DELETE}</Button>
        </RowActions>
      ),
    },
  ];

  return (
    <AdminPage
      title={copy.RENTERS_TITLE}
      actions={<Button variant="primary" onClick={() => open('new')}>{copy.NEW_RENTER}</Button>}
    >
      {!panel.open && message && <p className="text-md" role="alert">{message}</p>}
      <DataTable
        caption={copy.RENTERS_CAPTION}
        columns={columns}
        rows={renters}
        rowKey={(renter) => renter.id}
        emptyMessage={copy.NO_RENTERS}
      />
      <SlideOver
        open={panel.open}
        title={editing ? `${copy.EDIT} ${editing.name}` : copy.NEW_RENTER}
        onClose={close}
      >
        <RenterForm
          // A new form for each renter, so no value of the previous one stays.
          key={panel.target}
          renter={editing}
          onSave={save}
          onCancel={close}
        />
      </SlideOver>
    </AdminPage>
  );
}
