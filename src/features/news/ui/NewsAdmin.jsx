/**
 * Novedades (odd/tasks/news-admin S2 S3 S5): the posters the home page shows
 * between two dates. The admin sees the visible and scheduled ones, or the
 * expired ones, and creates, edits and deletes them in a side panel. The state
 * of each poster is read on today's date in Lima.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  AdminPage, Button, PageState, RowActions, SegmentedControl, SlideOver, useAdminBar,
} from '../../../components';
import { isLostAnswer } from '../../../shared/backend/resultCodes';
import { todayInLima } from '../../../shared/limaCalendar';
import useNewsAdmin from '../composition/useNewsAdmin';
import { isActive, newsDates, newsStatus } from '../domain/newsDates';
import NewsAdminForm from './NewsAdminForm';
import * as copy from './newsAdminCopy';

import './css/news-admin.css';

// Visible ones first, then the scheduled ones: by start date. Expired: the latest to end first.
const byStart = (a, b) => a.showFrom.localeCompare(b.showFrom);
const byLatestEnd = (a, b) => b.showUntil.localeCompare(a.showUntil);

export default function NewsAdmin() {
  const admin = useNewsAdmin();
  const inBar = useAdminBar();
  const [news, setNews] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [view, setView] = useState('active');
  // The panel keeps its target while it slides out: 'new' or the id being edited.
  const [panel, setPanel] = useState({ open: false, target: 'new' });
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const list = admin?.list;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const result = await list();
    if (result.ok) setNews(result.data);
    else setLoadFailed(true);
  }, [list]);

  useEffect(() => {
    if (list) load();
  }, [list, load]);

  // A reload can lose the poster being edited (another admin deleted it): its
  // panel would turn into a new poster with its values, so it closes and says why.
  useEffect(() => {
    if (!panel.open || panel.target === 'new' || !news) return;
    if (news.some((item) => item.id === panel.target)) return;
    setPanel((previous) => ({ ...previous, open: false }));
    setMessage(copy.NOT_FOUND);
  }, [news, panel]);

  if (!admin) return null;

  const description = inBar ? copy.PHONE_SUBTITLE : copy.LEAD;
  if (loadFailed || !news) {
    return (
      <AdminPage title={copy.TITLE} description={description}>
        {loadFailed
          ? <PageState kind="error" message={copy.LOAD_ERROR} onRetry={load} />
          : <PageState kind="loading" message={copy.LOADING} />}
      </AdminPage>
    );
  }

  const today = todayInLima(new Date());
  const shown = view === 'active'
    ? news.filter((item) => isActive(item, today)).sort(byStart)
    : news.filter((item) => !isActive(item, today)).sort(byLatestEnd);
  const editing = news.find((item) => item.id === panel.target);
  const open = (target) => { setMessage(null); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  const write = async (call) => {
    setSaving(true);
    const result = await call();
    setSaving(false);
    // An unconfirmed save may have gone through: the list shows whether it did.
    if (result.ok || isLostAnswer(result.code)) await load();
    return result;
  };

  const save = async (fields) => {
    const result = await write(() => (
      editing ? admin.update(editing, fields) : admin.create(fields)
    ));
    if (result.ok) close();
    return result;
  };

  const remove = async (item) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDelete(item))) return;
    setMessage(null);
    const result = await write(() => admin.remove(item));
    if (!result.ok) setMessage(copy.saveErrorMessage(result.code));
  };

  return (
    <AdminPage
      title={copy.TITLE}
      description={description}
      actions={<Button variant="primary" data-creates onClick={() => open('new')}>{copy.NEW}</Button>}
    >
      {inBar && <p className="news-admin__lead">{copy.LEAD}</p>}
      {!panel.open && message && <p role="alert">{message}</p>}
      <div className="news-admin__views">
        <SegmentedControl
          legend={copy.VIEW_LEGEND}
          options={copy.VIEWS}
          value={view}
          onChange={setView}
        />
      </div>
      <ul className="news-admin__list" aria-label={copy.LIST_LABEL}>
        {shown.length === 0 && <li className="news-admin__empty">{copy.EMPTY[view]}</li>}
        {shown.map((item) => {
          const status = newsStatus(item, today);
          return (
            <li key={item.id} className={`news-admin__row news-admin__row--${status}`}>
              <img className="news-poster news-admin__poster" src={item.url} alt="" />
              <div className="news-admin__text">
                <span className="news-admin__description">{item.description ?? copy.NO_DESCRIPTION}</span>
                <span className="news-admin__dates">{newsDates(item)}</span>
              </div>
              <span className={`news-admin__status news-admin__status--${status}`}>{copy.STATUS[status]}</span>
              <RowActions>
                <Button size="sm" disabled={saving} onClick={() => open(item.id)} aria-label={copy.editLabel(item)}>{copy.EDIT}</Button>
                <Button size="sm" variant="ghost" disabled={saving} onClick={() => remove(item)} aria-label={copy.deleteLabel(item)}>{copy.DELETE}</Button>
              </RowActions>
            </li>
          );
        })}
      </ul>
      <SlideOver open={panel.open} title={editing ? copy.EDIT_TITLE : copy.NEW} onClose={close}>
        <NewsAdminForm
          // A new form for each poster, so no value of the previous one stays.
          key={panel.target}
          news={editing}
          today={today}
          onSave={save}
          onCancel={close}
        />
      </SlideOver>
    </AdminPage>
  );
}
