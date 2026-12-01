/**
 * Lista, a rentals page (odd/tasks/admin-shell-rentals-ux S4, S5, S8): one row per
 * rental, a repeating one included, each with one action, "Ver", that opens its
 * detail panel (payments, edit, cancel, restore and delete live there). On a phone
 * the table stacks into cards.
 */
import { useState } from 'react';

import {
  AdminPage, Button, DataTable, SegmentedControl,
} from '../../../components';
import PageState from './PageState';
import { useRentalsWorkspace } from './RentalsWorkspace';
import * as copy from './rentalsAdminCopy';
import * as listCopy from './rentalsListCopy';
import { listRows } from './rentalsListRows';

import './css/rentals-list.css';

const WHEN = [{ value: 'upcoming', label: copy.UPCOMING }, { value: 'past', label: copy.PAST }];

export default function RentalsList() {
  const {
    data, today, loadFailed, retry, message, openRental, openDetail,
  } = useRentalsWorkspace();
  const [when, setWhen] = useState('upcoming');

  if (!data) {
    return (
      <AdminPage title={copy.LIST_TITLE}>
        {loadFailed
          ? <PageState kind="error" message={copy.RENTALS_LOAD_ERROR} onRetry={retry} />
          : <PageState kind="loading" message={copy.LOADING} />}
      </AdminPage>
    );
  }

  const newRental = (variant) => (
    <Button variant={variant} onClick={() => openRental('new')}>{copy.NEW_RENTAL}</Button>
  );
  const nothing = data.rentals.length === 0 && data.recurringRentals.length === 0;

  const columns = [
    {
      key: 'name',
      header: copy.RENTER_HEADER,
      render: (row) => (
        <>
          {row.who}
          {row.repeats && <span className="rentals-list__pill">{listCopy.EVERY_WEEK}</span>}
        </>
      ),
    },
    { key: 'whenText', header: listCopy.WHEN_HEADER },
    { key: 'rentText', header: copy.RENT_HEADER, align: 'end' },
    { key: 'stateText', header: copy.STATUS_HEADER },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (row) => (
        <Button
          size="sm"
          aria-label={listCopy.seeLabel(row.name)}
          onClick={() => openDetail({ kind: row.kind, id: row.id })}
        >
          {listCopy.SEE}
        </Button>
      ),
    },
  ];

  return (
    <AdminPage title={copy.LIST_TITLE} actions={newRental('primary')}>
      {message && <p className="text-md" role="alert">{message}</p>}
      {nothing ? (
        <PageState kind="empty" message={copy.NO_RENTALS} action={newRental('secondary')} />
      ) : (
        <>
          <SegmentedControl
            legend={copy.WHEN_LEGEND}
            options={WHEN}
            value={when}
            onChange={setWhen}
          />
          <DataTable
            stacked
            caption={copy.RENTALS_CAPTION}
            columns={columns}
            rows={listRows({ data, today, when })}
            rowKey={(row) => row.key}
            emptyMessage={copy.NO_RENTALS}
          />
        </>
      )}
    </AdminPage>
  );
}
