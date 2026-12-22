/**
 * The admin screen of one list of the site (the videos, the reviews): the rows
 * in the order the site shows them, a panel to add or edit one, and a button to
 * remove one after a confirmation. The items come from the content the public
 * pages read, which is read again after every write.
 *
 * `rowOf(item)` answers the texts of its row (see ItemListRow), and `Form` gets
 * the `item` being edited, if any, and the `position` it starts from.
 */
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';

import {
  AdminPage, Button, ItemList, ItemListRow, PageState, SlideOver, useAdminBar,
} from '../../../components';
import { isLostAnswer } from '../../../shared/backend/resultCodes';
import { useContent } from '../../catalog/composition/ContentProvider';
import {
  DELETE, EDIT, NOT_FOUND, saveErrorMessage,
} from './siteContentCopy';

import './css/site-content.css';

export default function SiteItemsAdmin({
  copy, items = undefined, admin, rowOf, Form,
}) {
  const { status, retry } = useContent();
  const inBar = useAdminBar();
  // The panel keeps its target while it slides out: 'new' or the id being edited.
  const [panel, setPanel] = useState({ open: false, target: 'new' });
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  // A reload can lose the item being edited (another admin removed it): its panel
  // would turn into a new item with its values, so it closes and says why.
  useEffect(() => {
    if (!panel.open || panel.target === 'new' || !items) return;
    if (items.some((item) => item.id === panel.target)) return;
    setPanel((previous) => ({ ...previous, open: false }));
    setMessage(NOT_FOUND);
  }, [items, panel]);

  const description = inBar ? copy.PHONE_SUBTITLE : copy.LEAD;
  if (status !== 'ready') {
    return (
      <AdminPage title={copy.TITLE} description={description}>
        {status === 'loading'
          ? <PageState kind="loading" message={copy.LOADING} />
          : <PageState kind="error" message={copy.LOAD_ERROR} onRetry={retry} />}
      </AdminPage>
    );
  }

  const editing = items.find((item) => item.id === panel.target);
  const open = (target) => { setMessage(null); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  const write = async (call) => {
    setSaving(true);
    const result = await call();
    // An unconfirmed save may have gone through: the list shows whether it did.
    if (result.ok || isLostAnswer(result.code)) await retry();
    setSaving(false);
    return result;
  };

  const save = async (fields) => {
    const result = await write(() => (
      editing ? admin.update(editing.id, fields) : admin.create(fields)
    ));
    if (result.ok) close();
    return result;
  };

  const remove = async (item) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDelete(item))) return;
    setMessage(null);
    const result = await write(() => admin.remove(item.id));
    if (!result.ok) setMessage(saveErrorMessage(result.code));
  };

  return (
    <AdminPage
      title={copy.TITLE}
      description={description}
      actions={<Button variant="primary" data-creates onClick={() => open('new')}>{copy.NEW}</Button>}
    >
      {inBar && <p className="site-content__lead">{copy.LEAD}</p>}
      {!panel.open && message && <p className="site-content__alert" role="alert">{message}</p>}
      <div className="site-content__list">
        <ItemList label={copy.LIST_LABEL} emptyMessage={copy.EMPTY}>
          {items.map((item) => (
            // eslint-disable-next-line react/jsx-props-no-spreading
            <ItemListRow key={item.id} {...rowOf(item)}>
              <Button size="sm" disabled={saving} onClick={() => open(item.id)} aria-label={copy.editLabel(item)}>{EDIT}</Button>
              <Button size="sm" variant="ghost" disabled={saving} onClick={() => remove(item)} aria-label={copy.deleteLabel(item)}>{DELETE}</Button>
            </ItemListRow>
          ))}
        </ItemList>
      </div>
      <SlideOver open={panel.open} title={editing ? copy.EDIT_TITLE : copy.NEW} onClose={close}>
        <Form
          // A new form for each item, so no value of the previous one stays.
          key={panel.target}
          item={editing}
          position={editing?.position ?? Math.max(0, ...items.map((item) => item.position)) + 1}
          onSave={save}
          onCancel={close}
        />
      </SlideOver>
    </AdminPage>
  );
}

SiteItemsAdmin.propTypes = {
  copy: PropTypes.shape({
    TITLE: PropTypes.string.isRequired,
    LEAD: PropTypes.string.isRequired,
    PHONE_SUBTITLE: PropTypes.string.isRequired,
    LOADING: PropTypes.string.isRequired,
    LOAD_ERROR: PropTypes.string.isRequired,
    LIST_LABEL: PropTypes.string.isRequired,
    EMPTY: PropTypes.string.isRequired,
    NEW: PropTypes.string.isRequired,
    EDIT_TITLE: PropTypes.string.isRequired,
    editLabel: PropTypes.func.isRequired,
    deleteLabel: PropTypes.func.isRequired,
    confirmDelete: PropTypes.func.isRequired,
  }).isRequired,
  items: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired, position: PropTypes.number.isRequired,
  })),
  admin: PropTypes.shape({
    create: PropTypes.func.isRequired,
    update: PropTypes.func.isRequired,
    remove: PropTypes.func.isRequired,
  }).isRequired,
  rowOf: PropTypes.func.isRequired,
  Form: PropTypes.elementType.isRequired,
};
