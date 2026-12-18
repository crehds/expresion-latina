/**
 * The admin's Personas page (S2, S3, S13): the directory of people with and without an account,
 * a search, a panel to register or edit one, and the confirmation of a possible account match.
 * A row opens the person's file; `?edit=<id>` opens that person's form. After every write the
 * list is read again.
 */
import {
  useCallback, useEffect, useId, useRef, useState,
} from 'react';
import {
  Link, useLocation, useNavigate, useSearchParams,
} from 'react-router-dom';

import {
  AdminBar, Button, DataTable, PageState, SlideOver, useAdminBar,
} from '../../../../components';
import usePeopleAdmin from '../../composition/usePeopleAdmin';
import formatPhone from '../../domain/phone';
import { STATE_LABEL } from '../../../subscriptions/ui/subscriptionsCopy';
import usePeopleSubscriptions from './usePeopleSubscriptions';
import PossibleDuplicate from '../PossibleDuplicate';
import PersonForm from './PersonForm';
import PersonMatches from './PersonMatches';
import * as copy from './peopleAdminCopy';

import '../../../../pages/Admin/css/admin-people.css';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase())
  .join('');

export default function PeopleAdmin() {
  const admin = usePeopleAdmin();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const fileState = {
    back: { to: location.pathname + location.search, label: 'Volver a personas' },
  };
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // The panel keeps its content while it slides out.
  const [panel, setPanel] = useState({ open: false, kind: 'form', person: undefined });
  const [message, setMessage] = useState(null);
  // What the box holds is searched as the administrator types; "Buscar" searches it right away.
  const [typed, setTyped] = useState('');
  const subscriptions = usePeopleSubscriptions();
  const titleId = useId();
  const searchId = useId();
  const inBar = useAdminBar();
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

  // `?edit=<id>&from=file` comes from the person's file: closing or saving goes back to it, with
  // the file's own origin, which the file handed over in the router state.
  const close = ({ stay = false } = {}) => {
    setPanel((previous) => ({ ...previous, open: false }));
    if (editId && searchParams.get('from') === 'file' && !stay) {
      navigate(`/admin/people/${editId}`, { replace: true, state: location.state });
    } else if (editId) {
      searchParams.delete('from');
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
      close({ stay: true });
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

  const nowOf = (person) => {
    const held = subscriptions?.get(person.id) ?? [];
    if (!subscriptions) return person.isActive ? copy.PASS_ACTIVE : copy.NOTHING_ACTIVE;
    if (held.length === 0 && !person.isActive) return <span className="people-muted">{copy.NOTHING_ACTIVE}</span>;
    return (
      <span className="people-now">
        {held.map((sub) => (
          <span key={sub.id} className="people-now__line">
            {sub.label}
            <span className={`people-pill people-pill--${sub.state}`}>{STATE_LABEL[sub.state]}</span>
          </span>
        ))}
        {person.isActive && <span className="people-now__pass">{copy.PASS_ACTIVE}</span>}
      </span>
    );
  };

  const columns = [
    {
      key: 'person',
      header: copy.PERSON_HEADER,
      render: (person) => (
        <span className="people-name">
          <span className="people-name__avatar" aria-hidden="true">{initials(person.fullName)}</span>
          <span className="people-name__text">
            <Link
              className="people-name__link"
              to={`/admin/people/${person.id}`}
              state={fileState}
            >
              {person.fullName}
            </Link>
            {person.possibleDuplicate && (
              <PossibleDuplicate
                personId={person.id}
                personName={person.fullName}
                state={fileState}
              />
            )}
            {person.hasMatch && (
              <button type="button" className="people-name__match" onClick={() => open('match', person)} aria-label={copy.matchButton(person.fullName)}>
                {copy.MATCH_TITLE}
                : vincular
              </button>
            )}
          </span>
        </span>
      ),
    },
    {
      key: 'contact',
      header: copy.CONTACT_HEADER,
      render: (person) => (person.email ?? formatPhone(person.phone) ?? copy.NO_CONTACT),
    },
    {
      key: 'account',
      header: copy.ACCOUNT_HEADER,
      render: (person) => (person.accountId
        ? <span className="people-pill people-pill--account">{copy.WITH_ACCOUNT}</span>
        : <span className="people-pill people-pill--none">{copy.WITHOUT_ACCOUNT}</span>),
    },
    { key: 'now', header: copy.NOW_HEADER, render: nowOf },
    {
      key: 'see',
      header: <span className="sr-only">{copy.SEE_HEADER}</span>,
      align: 'end',
      render: (person) => (
        <Link
          className="people-see"
          to={`/admin/people/${person.id}`}
          state={fileState}
          aria-label={copy.see(person.fullName)}
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
        </Link>
      ),
    },
  ];

  const newButton = <Button variant="primary" data-creates onClick={() => open('form', undefined)}>{copy.NEW}</Button>;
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
  let subtitle;
  if (kind !== 'match') subtitle = person?.accountId ? copy.ACCOUNT_HINT : copy.REQUIRED_HINT;
  return (
    <section className="admin-page people-page" aria-labelledby={titleId}>
      {inBar ? (
        <AdminBar
          title={copy.TITLE}
          titleId={titleId}
          subtitle={people ? copy.peopleCount(people.length) : undefined}
        >
          {newButton}
        </AdminBar>
      ) : (
        <div className="people-page__head">
          <div className="people-page__text">
            <div className="people-page__title">
              <h2 className="heading-sm" id={titleId}>{copy.TITLE}</h2>
              {people && <span className="people-muted">{copy.peopleCount(people.length)}</span>}
            </div>
            <p className="people-muted">{copy.DESCRIPTION}</p>
          </div>
          {newButton}
        </div>
      )}
      <form
        className="people-search"
        role="search"
        onSubmit={(event) => { event.preventDefault(); load(typed); }}
      >
        <label className="people-search__label" htmlFor={searchId}>{copy.SEARCH_LABEL}</label>
        <div className="people-search__row">
          <input
            id={searchId}
            className="field__control"
            type="search"
            autoComplete="off"
            value={typed}
            onChange={(event) => { setTyped(event.target.value); setQuery(event.target.value); }}
          />
          <Button type="submit">{copy.SEARCH}</Button>
        </div>
      </form>
      {!panel.open && message && <p className="text-md" role="alert">{message}</p>}
      {content}
      <SlideOver open={panel.open} title={title} subtitle={subtitle} onClose={() => close()}>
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
            onCancel={() => close()}
            onRemove={person && !person.accountId ? () => remove(person) : undefined}
          />
        )}
      </SlideOver>
    </section>
  );
}
