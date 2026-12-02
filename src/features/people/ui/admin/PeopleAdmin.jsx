/**
 * The admin's Personas page (S2, S3, S13): the directory of people with and without an account,
 * a search, a panel to register or edit one, and the confirmation of a possible account match.
 * A row opens the person's file; `?edit=<id>` opens that person's form. After every write the
 * list is read again.
 */
import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import {
  AdminPage, Button, DataTable, PageState, RowActions, SearchField, SlideOver,
} from '../../../../components';
import usePeopleAdmin from '../../composition/usePeopleAdmin';
import PersonForm from './PersonForm';
import PersonMatches from './PersonMatches';
import * as copy from './peopleAdminCopy';

import '../../../../pages/Admin/css/admin-people.css';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase())
  .join('');

export default function PeopleAdmin() {
  const admin = usePeopleAdmin();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The panel keeps its content while it slides out.
  const [panel, setPanel] = useState({ open: false, kind: 'form', person: undefined });
  const [message, setMessage] = useState(null);
  const queryRef = useRef(query);
  queryRef.current = query;

  const search = admin?.search;
  const load = useCallback(async (text = queryRef.current) => {
    setLoadFailed(false);
    const result = await search(text);
    // A newer search has gone out since: this answer is stale.
    if (text !== queryRef.current) return;
    if (result.ok) setPeople(result.data);
    else setLoadFailed(true);
  }, [search]);

  useEffect(() => {
    if (!search) return undefined;
    const timer = setTimeout(() => load(query), query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [search, query, load]);

  const editId = searchParams.get('edit');
  const get = admin?.get;
  useEffect(() => {
    if (!get || !editId) return;
    get(editId).then((result) => {
      if (result.ok) setPanel({ open: true, kind: 'form', person: result.data });
    });
  }, [get, editId]);

  if (!admin) return null;

  const close = () => {
    setPanel((previous) => ({ ...previous, open: false }));
    if (editId) {
      searchParams.delete('edit');
      setSearchParams(searchParams, { replace: true });
    }
  };
  const open = (kind, person) => { setMessage(null); setPanel({ open: true, kind, person }); };

  const save = async (fields) => {
    const result = await admin.save(fields);
    if (result.ok) {
      close();
      await load();
    }
    return result;
  };

  const remove = async (person) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDelete(person.fullName))) return;
    const result = await admin.remove(person.id);
    if (result.ok) {
      close();
      await load();
    } else setMessage(copy.errorMessage(result.code));
  };

  const link = async ({ personId, accountPersonId }) => {
    const result = await admin.link({ personId, accountPersonId });
    if (result.ok) {
      close();
      await load();
    }
    return result;
  };

  const columns = [
    {
      key: 'person',
      header: copy.PERSON_HEADER,
      render: (person) => (
        <span className="people-name">
          <span className="people-name__avatar" aria-hidden="true">{initials(person.fullName)}</span>
          <Link to={`/admin/people/${person.id}`}>{person.fullName}</Link>
        </span>
      ),
    },
    { key: 'contact', header: copy.CONTACT_HEADER, render: (person) => person.email ?? person.phone ?? copy.NO_CONTACT },
    { key: 'account', header: copy.ACCOUNT_HEADER, render: (person) => (person.accountId ? copy.WITH_ACCOUNT : copy.WITHOUT_ACCOUNT) },
    { key: 'now', header: copy.NOW_HEADER, render: (person) => (person.isActive ? copy.PASS_ACTIVE : copy.NOTHING_ACTIVE) },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (person) => (
        <RowActions>
          <Button size="sm" onClick={() => open('form', person)} aria-label={`${copy.EDIT} ${person.fullName}`}>{copy.EDIT}</Button>
          {person.hasMatch && (
            <Button size="sm" variant="primary" onClick={() => open('match', person)} aria-label={copy.matchButton(person.fullName)}>
              {copy.MATCH_TITLE}
              : vincular
            </Button>
          )}
        </RowActions>
      ),
    },
  ];

  const newButton = <Button variant="primary" onClick={() => open('form', undefined)}>{copy.NEW}</Button>;
  let content;
  if (loadFailed) content = <PageState kind="error" message={copy.LOAD_ERROR} onRetry={() => load()} />;
  else if (!people) content = <PageState kind="loading" message={copy.LOADING} />;
  else {
    content = (
      <DataTable
        stacked
        caption={copy.CAPTION}
        columns={columns}
        rows={people}
        rowKey={(person) => person.id}
        emptyMessage={copy.NONE}
      />
    );
  }

  const { person, kind } = panel;
  let title = copy.NEW;
  if (kind === 'match') title = copy.MATCH_TITLE;
  else if (person) title = copy.editTitle(person.fullName);
  return (
    <AdminPage
      title={copy.TITLE}
      description={people ? `${copy.peopleCount(people.length)}. ${copy.DESCRIPTION}` : copy.DESCRIPTION}
      actions={newButton}
    >
      <SearchField label={copy.SEARCH_LABEL} value={query} onChange={setQuery} />
      {!panel.open && message && <p className="text-md" role="alert">{message}</p>}
      {content}
      <SlideOver open={panel.open} title={title} onClose={close}>
        {kind === 'match' ? (
          <PersonMatches
            key={person?.id}
            personId={person.id}
            listMatches={admin.listMatches}
            onLink={(match) => link({
              personId: match.personId,
              accountPersonId: match.accountPersonId,
            })}
          />
        ) : (
          <PersonForm
            key={person?.id ?? 'new'}
            person={person}
            findDuplicates={admin.findDuplicates}
            onSave={save}
            onCancel={close}
            onRemove={person && !person.accountId ? () => remove(person) : undefined}
          />
        )}
      </SlideOver>
    </AdminPage>
  );
}
