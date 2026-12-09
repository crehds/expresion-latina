/**
 * Joins a guest flagged as a possible duplicate with the person it repeats (S3, S11; D7). It finds
 * the other record by the guest's email and phone, shows both and what the join does, asks once
 * more ("No se puede deshacer") and calls the merge. Nothing is joined on its own.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useId, useMemo, useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import {
  AdminBar, Button, PageState, useAdminBar,
} from '../../../../components';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import useBack from '../../../../shared/navigation/useBack';
import useSubscriptionsAdmin from '../../../subscriptions/composition/useSubscriptionsAdmin';
import { STATE_LABEL } from '../../../subscriptions/ui/subscriptionsCopy';
import useCoursesCatalog from '../../../subscriptions/ui/admin/useCoursesCatalog';
import usePeopleAdmin from '../../composition/usePeopleAdmin';
import formatPhone from '../../domain/phone';
import MergeConfirm from './MergeConfirm';
import { holdingsOf, reasonsOf, sidesOf } from './mergeModel';
import * as copy from './mergeCopy';

import './css/people-merge.css';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase())
  .join('');

function PersonCard({
  label, person, holdsLabel, holdings, note, keeps = false,
}) {
  return (
    <section className={`people-merge__card${keeps ? ' people-merge__card--keeps' : ''}`} aria-label={label}>
      <span className="people-merge__label">{label}</span>
      <div className="people-merge__who">
        <span className="people-merge__avatar" aria-hidden="true">{initials(person.fullName)}</span>
        <span className="people-merge__identity">
          <span className="people-merge__name">{person.fullName}</span>
          <span className={`people-merge__chip${person.accountId ? ' people-merge__chip--account' : ''}`}>
            {person.accountId ? copy.WITH_ACCOUNT : copy.WITHOUT_ACCOUNT}
          </span>
        </span>
      </div>
      <dl className="people-merge__facts">
        <dt>{copy.EMAIL}</dt>
        <dd>{person.email ?? <span className="people-merge__muted">{copy.NO_EMAIL}</span>}</dd>
        <dt>{copy.PHONE}</dt>
        <dd>{person.phone ? formatPhone(person.phone) : <span className="people-merge__muted">{copy.NO_PHONE}</span>}</dd>
        <dt>{holdsLabel}</dt>
        <dd>
          {holdings.length === 0
            ? <span className="people-merge__muted">{copy.NOTHING}</span>
            : holdings.map((held) => (
              <span key={held.id} className="people-merge__held">
                {`${held.label} · `}
                <span className={`people-merge__state people-merge__state--${held.state}`}>{STATE_LABEL[held.state]}</span>
              </span>
            ))}
        </dd>
      </dl>
      <span className="people-merge__muted">{note}</span>
    </section>
  );
}

PersonCard.propTypes = {
  label: PropTypes.string.isRequired,
  person: PropTypes.shape({
    fullName: PropTypes.string,
    accountId: PropTypes.string,
    email: PropTypes.string,
    phone: PropTypes.string,
  }).isRequired,
  holdsLabel: PropTypes.string.isRequired,
  holdings: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  note: PropTypes.string.isRequired,
  keeps: PropTypes.bool,
};

export default function PeopleMerge({ personId }) {
  const admin = usePeopleAdmin();
  const subscriptions = useSubscriptionsAdmin();
  const catalog = useCoursesCatalog();
  const navigate = useNavigate();
  const location = useLocation();
  const origin = useBack({ to: '/admin/people', label: 'Volver a personas' });
  const inBar = useAdminBar();
  const pickId = useId();
  const [head, setHead] = useState({ phase: 'loading' });
  const [chosenId, setChosenId] = useState(null);
  const [sides, setSides] = useState(null);
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState(null);
  const closeAsk = useCallback(() => setAsking(false), []);

  const load = useCallback(async () => {
    setHead({ phase: 'loading' });
    const found = await admin.get(personId);
    if (!found.ok) {
      setHead({ phase: found.code === RESULT_CODES.NOT_FOUND ? 'missing' : 'failed' });
      return;
    }
    const flagged = found.data;
    const matches = await admin.findDuplicates({
      email: flagged.email, phone: flagged.phone, excludeId: flagged.id,
    });
    if (!matches.ok) {
      setHead({ phase: 'failed' });
      return;
    }
    setChosenId(matches.data[0]?.id ?? null);
    setHead({ phase: matches.data.length ? 'ready' : 'none', flagged, matches: matches.data });
  }, [admin, personId]);

  useEffect(() => { if (admin) load(); }, [admin, load]);

  const { flagged, matches } = head;
  useEffect(() => {
    if (!admin || !chosenId || !flagged) return undefined;
    let current = true;
    const holdingsOfPerson = async (id) => {
      if (!subscriptions) return { ok: true, data: [] };
      const [list, details] = await Promise.all([
        subscriptions.list({ personId: id }), subscriptions.listDetails({ personId: id }),
      ]);
      return list.ok && details.ok
        ? { ok: true, data: { list: list.data, details: details.data } }
        : { ok: false };
    };
    setSides(null);
    Promise.all([admin.get(chosenId), holdingsOfPerson(flagged.id), holdingsOfPerson(chosenId)])
      .then(([other, mine, theirs]) => {
        if (!current) return;
        setSides(other.ok && mine.ok && theirs.ok
          ? { other: other.data, mine: mine.data, theirs: theirs.data }
          : { failed: true });
      });
    return () => { current = false; };
  }, [admin, subscriptions, chosenId, flagged]);

  const view = useMemo(() => {
    if (!sides || sides.failed || catalog.status === 'loading') return null;
    const now = new Date();
    const held = (data) => (data.list
      ? holdingsOf(data.list, data.details, catalog.courses, now) : []);
    const { keep, drop, twoAccounts } = sidesOf(flagged, sides.other);
    const holdingsById = {
      [flagged.id]: held(sides.mine), [sides.other.id]: held(sides.theirs),
    };
    return {
      keep,
      drop,
      twoAccounts,
      keepHoldings: holdingsById[keep.id],
      dropHoldings: holdingsById[drop.id],
      reasons: reasonsOf(matches.find((m) => m.id === chosenId), flagged),
    };
  }, [sides, catalog, flagged, matches, chosenId]);

  if (!admin) return null;

  const back = (
    <Link className="people-merge__back" to={origin.to}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      {origin.label}
    </Link>
  );
  const bar = <AdminBar title={copy.TITLE} subtitle={copy.DESCRIPTION} back={origin} />;
  const header = inBar ? bar : (
    <>
      {back}
      <div className="people-merge__title">
        <h2 className="heading-sm">{copy.TITLE}</h2>
        <p className="people-merge__muted">{copy.DESCRIPTION}</p>
      </div>
    </>
  );
  const wrap = (children) => (
    <section className="admin-page people-merge" aria-label={copy.TITLE}>
      {header}
      {children}
    </section>
  );

  if (head.phase === 'loading') return wrap(<PageState kind="loading" message={copy.LOADING} />);
  if (head.phase === 'missing') return wrap(<PageState kind="empty" message={copy.NOT_FOUND} />);
  if (head.phase === 'failed') return wrap(<PageState kind="error" message={copy.LOAD_ERROR} onRetry={load} />);
  if (head.phase === 'none') return wrap(<PageState kind="empty" message={copy.NO_OTHER} />);
  if (sides?.failed || catalog.status === 'error') {
    return wrap(<PageState kind="error" message={copy.LOAD_ERROR} onRetry={() => { setSides(null); load(); }} />);
  }

  const picker = matches.length > 1 && (
    <fieldset className="people-merge__pick" aria-labelledby={pickId}>
      <legend id={pickId}>{copy.PICK_LEGEND}</legend>
      {matches.map((match) => (
        <span key={match.id} className="people-merge__option">
          <input
            id={`${pickId}-${match.id}`}
            type="radio"
            name="other"
            checked={match.id === chosenId}
            onChange={() => { setFailure(null); setChosenId(match.id); }}
          />
          <label htmlFor={`${pickId}-${match.id}`}>{match.fullName}</label>
        </span>
      ))}
    </fieldset>
  );
  if (!view) {
    return wrap(
      <>
        {picker}
        <PageState kind="loading" message={copy.LOADING} />
      </>,
    );
  }

  const {
    keep, drop, twoAccounts, keepHoldings, dropHoldings, reasons,
  } = view;
  const movedNames = dropHoldings.map((held) => held.name);
  const join = async () => {
    const result = await admin.merge({ keepId: keep.id, dropId: drop.id });
    if (result.ok) {
      navigate(`/admin/people/${result.data.id}`, { state: location.state });
      return;
    }
    setAsking(false);
    setFailure(copy.errorMessage(result.code));
  };

  return wrap(
    <>
      {picker}
      <div className="people-merge__band" role="status">
        <span className="people-merge__band-title">{copy.WHY}</span>
        <span>{reasons.join(' · ')}</span>
      </div>
      {twoAccounts && (
        <div className="people-merge__warning" role="alert">
          <p>{copy.TWO_ACCOUNTS}</p>
          <p className="people-merge__muted">{copy.TWO_ACCOUNTS_HINT}</p>
        </div>
      )}
      {failure && <p className="people-merge__failure" role="alert">{failure}</p>}
      <div className="people-merge__cards">
        <PersonCard
          keeps
          label={copy.KEEPS}
          person={keep}
          holdsLabel={copy.HAS}
          holdings={keepHoldings}
          note={keep.accountId ? copy.KEPT_NOTE : copy.KEPT_GUEST_NOTE}
        />
        <PersonCard
          label={twoAccounts ? copy.OTHER : copy.JOINS}
          person={drop}
          holdsLabel={twoAccounts ? copy.HAS : copy.SIGNED_UP_TO}
          holdings={dropHoldings}
          note={twoAccounts ? copy.OWN_ACCOUNT : copy.DISAPPEARS_NOTE}
        />
      </div>
      {!twoAccounts && (
        <section className="people-merge__effects" aria-labelledby="people-merge-effects">
          <h3 className="heading-xs" id="people-merge-effects">{copy.EFFECTS_TITLE}</h3>
          <ul>
            <li>{(keep.accountId ? copy.keptAccount : copy.keptGuest)(keep.fullName)}</li>
            {movedNames.length > 0 && <li>{copy.movesSignUps(movedNames)}</li>}
            <li>{copy.KEEPS_DATA}</li>
            <li>{copy.DROPPED_GONE}</li>
          </ul>
        </section>
      )}
      <div className="people-merge__actions">
        <Button variant="primary" disabled={twoAccounts} onClick={() => { setFailure(null); setAsking(true); }}>{copy.MERGE}</Button>
        <Link className="button button--secondary button--md" to={origin.to}>{twoAccounts ? copy.BACK : copy.CANCEL}</Link>
      </div>
      {!twoAccounts && <span className="people-merge__muted">{copy.CONFIRM_HINT}</span>}
      {asking && (
        <MergeConfirm
          title={copy.confirmTitle(drop.fullName, keep.fullName)}
          body={copy.confirmBody(movedNames, keep.fullName)}
          onConfirm={join}
          onClose={closeAsk}
        />
      )}
    </>,
  );
}

PeopleMerge.propTypes = { personId: PropTypes.string.isRequired };
