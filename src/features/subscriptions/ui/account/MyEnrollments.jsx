/**
 * Mis suscripciones and Mis pagos of Mi cuenta (S10, S11): the member's own requests, newest
 * first as the service gives them, and the payments they hold. Read-only, except cancelling a
 * pending request that has not expired, behind a confirmation. Both sections are cards of the
 * page's grid; without the service nothing is drawn, and without a person they say nothing is
 * there yet.
 */
import PropTypes from 'prop-types';
import { useCallback, useEffect, useState } from 'react';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../../shared/dateOnly';
import useMySubscriptions from '../../composition/useMySubscriptions';
import { subscriptionState } from '../../domain/subscriptions';
import {
  METHOD_LABEL, ORIGIN_LABEL, STATE_LABEL, formatSoles,
} from '../subscriptionsCopy';
import {
  CANCEL_QUESTION, CANCEL_REQUEST, CONFIRM_CANCEL, KEEP_REQUEST, LOAD_FAILED, NO_PAYMENTS,
  NO_SUBSCRIPTIONS, PENDING_NOTE, RENEW_NOTE, cancelErrorMessage, subscriptionLine,
} from './accountSubscriptionsCopy';

function Request({ subscription, state, onCancelled }) {
  const service = useMySubscriptions();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState(null);

  const cancel = async () => {
    setBusy(true);
    setErrorCode(null);
    const result = await service.cancel(subscription.id);
    if (result.ok) {
      await onCancelled();
    } else {
      setErrorCode(result.code ?? RESULT_CODES.UNKNOWN);
    }
    setBusy(false);
  };

  return (
    <li className="account__item">
      <span className="account__item-head">
        <strong>{subscription.packageName ?? ORIGIN_LABEL[subscription.origin]}</strong>
        <span className="account__chip">{STATE_LABEL[state] ?? state}</span>
      </span>
      <span className="text-md">{subscriptionLine(subscription)}</span>
      {state === 'pending' && <span className="account__hint">{PENDING_NOTE}</span>}
      {errorCode && <p className="account__message" role="alert">{cancelErrorMessage(errorCode)}</p>}
      {state === 'pending' && !asking && (
        <button type="button" className="auth-button account__button" onClick={() => setAsking(true)}>
          {CANCEL_REQUEST}
        </button>
      )}
      {state === 'pending' && asking && (
        <div className="account__confirm" role="group" aria-label={CANCEL_QUESTION}>
          <p className="account__text">{CANCEL_QUESTION}</p>
          <div className="account__actions">
            <button type="button" className="auth-button account__button" disabled={busy} onClick={cancel}>
              {CONFIRM_CANCEL}
            </button>
            <button
              type="button"
              className="auth-button account__button"
              disabled={busy}
              onClick={() => { setAsking(false); setErrorCode(null); }}
            >
              {KEEP_REQUEST}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

Request.propTypes = {
  subscription: PropTypes.shape({
    id: PropTypes.string.isRequired,
    origin: PropTypes.string,
    packageName: PropTypes.string,
    plans: PropTypes.arrayOf(PropTypes.shape({ classCount: PropTypes.number })).isRequired,
  }).isRequired,
  state: PropTypes.string.isRequired,
  onCancelled: PropTypes.func.isRequired,
};

export default function MyEnrollments({ person = null, loading = false }) {
  const service = useMySubscriptions();
  const personId = person?.id;
  const [list, setList] = useState({ status: 'loading', items: [] });

  const load = useCallback(async () => {
    if (!service || !personId) {
      return;
    }
    const result = await service.list(personId);
    setList(result.ok ? { status: 'ready', items: result.data } : { status: 'error', items: [] });
  }, [service, personId]);

  useEffect(() => { load(); }, [load]);

  if (!service) {
    return null;
  }

  const items = personId ? list.items : [];
  const now = new Date();
  const payments = items.flatMap((s) => s.payments.map((p) => ({
    ...p, name: s.packageName ?? ORIGIN_LABEL[s.origin],
  })));
  const waiting = loading || (personId && list.status === 'loading');

  return (
    <>
      <section className="account__card account__section" aria-labelledby="account-subscriptions-title">
        <h2 className="heading-sm account__heading" id="account-subscriptions-title">Mis suscripciones</h2>
        {waiting && <p className="text-md account__text" role="status">Cargando…</p>}
        {list.status === 'error' && personId && (
          <p className="account__message" role="alert">{LOAD_FAILED}</p>
        )}
        {!waiting && list.status !== 'error' && items.length === 0 && (
          <p className="text-md account__text">{NO_SUBSCRIPTIONS}</p>
        )}
        {items.length > 0 && (
          <ul className="account__list">
            {items.map((s) => (
              <Request
                key={s.id}
                subscription={s}
                state={subscriptionState({ status: s.status, expiresAt: s.expiresAt, now })}
                onCancelled={load}
              />
            ))}
          </ul>
        )}
        <p className="text-md account__text account__note">{RENEW_NOTE}</p>
      </section>

      <section className="account__card account__section" aria-labelledby="account-payments-title">
        <h2 className="heading-sm account__heading" id="account-payments-title">Mis pagos</h2>
        {payments.length > 0 ? (
          <ul className="account__list">
            {payments.map((p) => (
              <li key={p.id} className="account__item">
                <strong>{formatSoles(p.amount)}</strong>
                <span className="text-md">
                  {`${METHOD_LABEL[p.method] ?? p.method} · ${formatDateOnlyOrNull(p.paidOn) ?? ''}`}
                </span>
                <span className="account__hint">{p.name}</span>
              </li>
            ))}
          </ul>
        ) : (
          !waiting && <p className="text-md account__text">{NO_PAYMENTS}</p>
        )}
      </section>
    </>
  );
}

MyEnrollments.propTypes = {
  loading: PropTypes.bool,
  person: PropTypes.shape({ id: PropTypes.string }),
};
