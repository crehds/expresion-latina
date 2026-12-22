/**
 * Clases sueltas (S12): the academy's single classes, next or past (`?view=upcoming | past`), each
 * with its places and pending sign-ups. "Nueva clase suelta" opens the panel; a row opens the class
 * carrying where it came from.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import {
  AdminPage, Button, DataTable, PageState, SegmentedControl,
} from '../../../../components';
import { formatSoles } from '../../../subscriptions/ui/subscriptionsCopy';
import useSingleClassesAdmin from '../../composition/useSingleClassesAdmin';
import { placesLeft } from '../../domain/admin/classModel';
import SingleClassPanel from './SingleClassPanel';
import * as copy from './singleClassesCopy';
import useClassOptions from './useClassOptions';

import '../../../../pages/Admin/css/admin-subscriptions.css';
import './css/single-classes-admin.css';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0])
  .join('')
  .toUpperCase();

export default function SingleClassesList() {
  const admin = useSingleClassesAdmin();
  const options = useClassOptions();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const view = copy.VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : 'upcoming';
  const [lists, setLists] = useState(null);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const [upcoming, past] = await Promise.all([admin.list('upcoming'), admin.list('past')]);
    if (upcoming.ok && past.ok) setLists({ upcoming: upcoming.data, past: past.data });
    else setFailed(true);
  }, [admin]);

  useEffect(() => {
    if (admin) load();
  }, [admin, load]);

  if (!admin) return null;
  if (failed || options.status === 'error' || !lists || options.status === 'loading') {
    return (
      <AdminPage title={copy.LIST_TITLE}>
        {failed || options.status === 'error'
          ? <PageState kind="error" message={copy.LOAD_ERROR} onRetry={() => { load(); options.reload(); }} />
          : <PageState kind="loading" message={copy.LOADING} />}
      </AdminPage>
    );
  }

  const current = copy.VIEWS.find((v) => v.value === view);
  const back = { back: { to: location.pathname + location.search, label: copy.BACK_TO_LIST } };
  const onSave = async (fields) => {
    const result = await admin.save(fields);
    if (result.ok) {
      setCreating(false);
      await load();
    }
    return result;
  };
  const setView = (value) => {
    const next = new URLSearchParams(params);
    next.set('view', value);
    setParams(next, { replace: true });
  };

  const cancelled = <span className="single-classes__chip">{copy.CANCELLED}</span>;
  const columns = [
    {
      key: 'class',
      header: copy.COLUMNS.class,
      render: (row) => (
        <span className="single-classes__stack">
          <Link className="admin-subscriptions__name" to={`/admin/single-classes/${row.id}`} state={back}>
            {row.name}
          </Link>
          <span className="single-classes__muted">{row.genreName}</span>
        </span>
      ),
    },
    {
      key: 'teacher',
      header: copy.COLUMNS.teacher,
      render: (row) => (
        <span className="admin-subscriptions__who">
          <span className="admin-subscriptions__avatar" aria-hidden="true">{initials(row.teacherName)}</span>
          {row.teacherName}
        </span>
      ),
    },
    {
      key: 'when',
      header: copy.COLUMNS.when,
      render: (row) => (
        <span className="single-classes__stack">
          <span>{copy.listDate(row.day)}</span>
          <span className="single-classes__muted">{`${row.startsAt} a ${row.endsAt}`}</span>
        </span>
      ),
    },
    {
      key: 'price', header: copy.COLUMNS.price, align: 'end', render: (row) => formatSoles(row.price),
    },
    view === 'upcoming'
      ? {
        key: 'places',
        header: copy.COLUMNS.places,
        // A cancelled class has neither places nor attendance to count.
        render: (row) => (row.cancelledAt ? cancelled : (
          <span className="single-classes__stack">
            <span className="single-classes__strong">{copy.placesOf(row)}</span>
            {placesLeft(row) === 0
              ? <span className="single-classes__chip">{copy.FULL}</span>
              : <span className="single-classes__muted">{copy.leftText(placesLeft(row))}</span>}
          </span>
        )),
      }
      : {
        key: 'attendance',
        header: copy.COLUMNS.attendance,
        render: (row) => (row.cancelledAt ? cancelled : (
          <span className="single-classes__stack">
            <span className="single-classes__strong">{copy.cameText(row.attended)}</span>
            <span className="single-classes__muted">{copy.ofPlaces(row.places)}</span>
          </span>
        )),
      },
    {
      key: 'pending',
      header: copy.COLUMNS.pending,
      render: (row) => (row.pending > 0
        ? <span className="single-classes__chip single-classes__chip--warn">{copy.pendingText(row.pending)}</span>
        : <span className="single-classes__muted">{copy.NONE}</span>),
    },
    {
      key: 'actions',
      header: copy.COLUMNS.actions,
      align: 'end',
      render: (row) => (
        <Link
          className="single-classes__open"
          to={`/admin/single-classes/${row.id}`}
          state={back}
          aria-label={copy.openLabel(row.name)}
        >
          {copy.OPEN}
        </Link>
      ),
    },
  ];

  return (
    <AdminPage
      title={copy.LIST_TITLE}
      description={copy.LIST_DESCRIPTION}
      actions={<Button variant="primary" data-creates onClick={() => setCreating(true)}>{copy.NEW_CLASS}</Button>}
    >
      <div className="admin-subscriptions__filter">
        <SegmentedControl
          legend={copy.VIEW_LEGEND}
          options={copy.VIEWS.map(({ value, label }) => ({
            value, label: `${label} (${lists[value].length})`,
          }))}
          value={view}
          onChange={setView}
        />
      </div>
      {lists[view].length === 0
        ? <PageState kind="empty" message={current.empty} />
        : (
          <DataTable
            stacked
            caption={current.caption}
            columns={columns}
            rows={lists[view]}
            rowKey={(row) => row.id}
            emptyMessage={current.empty}
          />
        )}
      <SingleClassPanel
        open={creating}
        genres={options.genres}
        teachers={options.teachers}
        holidays={options.holidays}
        admin={admin}
        onSave={onSave}
        onClose={() => setCreating(false)}
      />
    </AdminPage>
  );
}
