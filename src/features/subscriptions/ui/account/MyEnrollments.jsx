/**
 * Mis suscripciones and Mis pagos of Mi cuenta (S10, S11): the member's own requests, newest
 * first as the service gives them, and the payments they hold. Read-only, except cancelling a
 * pending request that has not expired, behind a confirmation. Both sections are cards of the
 * page's grid; without the service nothing is drawn, and without a person they say nothing is
 * there yet.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import PlanAttendance from '../../../courseAttendance/ui/account/PlanAttendance';
import useMyAttendance from '../../../courseAttendance/ui/account/useMyAttendance';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../../shared/dateOnly';
import useMySingleClasses from '../../../singleClasses/composition/useMySingleClasses';
import SingleClassSignup from '../../../singleClasses/ui/account/SingleClassSignup';
import { signupPaymentSubject } from '../../../singleClasses/ui/singleClassCopy';
import useMySubscriptions from '../../composition/useMySubscriptions';
import { subscriptionState } from '../../domain/subscriptions';
import {
  METHOD_LABEL, STATE_LABEL, formatSoles,
} from '../subscriptionsCopy';
import {
  CANCEL_QUESTION, CANCEL_REQUEST, CONFIRM_CANCEL, KEEP_REQUEST, LOAD_FAILED, NO_PAYMENTS,
  NO_SUBSCRIPTIONS, PENDING_NOTE, RENEW_NOTE, cancelErrorMessage, paymentSubject, reasonText,
  subscriptionLine, subscriptionTitle,
} from './accountSubscriptionsCopy';
import useCatalogNames from './useCatalogNames';

function Request({
  subscription, state, names = null, attendance = null, now, onCancelled,
}) {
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
        <span className="account__name">{subscriptionTitle(subscription, names)}</span>
        <span className={`account__chip account__chip--${state}`}>{STATE_LABEL[state] ?? state}</span>
      </span>
      <span className="account__line">{subscriptionLine(subscription, names)}</span>
      {state === 'confirmed' && attendance && names?.catalog && subscription.plans
        .filter((plan) => plan.courseId)
        .map((plan) => (
          <PlanAttendance
            key={plan.id}
            plan={plan}
            title={names.courses.get(plan.courseId) ?? ''}
            catalog={names.catalog}
            absences={attendance.absences}
            makeups={attendance.makeups}
            agreements={attendance.agreements ?? []}
            misses={attendance.misses ?? []}
            now={now}
          />
        ))}
      {state === 'pending' && <span className="account__hint">{PENDING_NOTE}</span>}
      {state === 'rejected' && subscription.rejectionReason && (
        <span className="account__hint">{reasonText(subscription.rejectionReason)}</span>
      )}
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
            <button type="button" className="auth-button account__button account__button--primary" disabled={busy} onClick={cancel}>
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
    rejectionReason: PropTypes.string,
    plans: PropTypes.arrayOf(PropTypes.shape({ classCount: PropTypes.number })).isRequired,
  }).isRequired,
  state: PropTypes.string.isRequired,
  names: PropTypes.shape({
    courses: PropTypes.instanceOf(Map),
    cycles: PropTypes.instanceOf(Map),
    catalog: PropTypes.shape({}),
  }),
  attendance: PropTypes.shape({
    absences: PropTypes.arrayOf(PropTypes.shape({})),
    makeups: PropTypes.arrayOf(PropTypes.shape({})),
    agreements: PropTypes.arrayOf(PropTypes.shape({})),
    misses: PropTypes.arrayOf(PropTypes.shape({})),
  }),
  now: PropTypes.instanceOf(Date).isRequired,
  onCancelled: PropTypes.func.isRequired,
};

export default function MyEnrollments({ person = null, loading = false }) {
  const service = useMySubscriptions();
  const singleService = useMySingleClasses();
  const personId = person?.id;
  const [list, setList] = useState({ status: 'loading', items: [] });
  const [singles, setSingles] = useState({ status: 'loading', items: [] });
  const names = useCatalogNames();
  const confirmedPlanIds = list.items
    .filter((s) => s.status === 'confirmed')
    .flatMap((s) => s.plans.filter((p) => p.courseId).map((p) => p.id));
  const attendance = useMyAttendance(personId ? confirmedPlanIds : []);
  const heading = useRef(null);

  const load = useCallback(async () => {
    if (!service || !personId) {
      return;
    }
    const result = await service.list(personId);
    setList(result.ok ? { status: 'ready', items: result.data } : { status: 'error', items: [] });
  }, [service, personId]);

  useEffect(() => { load(); }, [load]);

  // A single-class sign-up is drawn from its own read: the member cannot read single_classes.
  useEffect(() => {
    if (!singleService || !personId) {
      return;
    }
    singleService.listSignups().then((result) => {
      setSingles(result.ok ? { status: 'ready', items: result.data } : { status: 'error', items: [] });
    });
  }, [singleService, personId]);

  if (!service) {
    return null;
  }

  const all = personId ? list.items : [];
  // A single class is drawn from its sign-up (below); every other request as it always was.
  const items = singleService ? all.filter((s) => s.origin !== 'single') : all;
  const signups = personId && singleService ? singles.items : [];
  const signupNames = new Map(signups.map((u) => [u.subscriptionId, u.name]));
  const now = new Date();
  const payments = all.flatMap((s) => s.payments.map((p) => ({
    ...p,
    name: signupNames.has(s.id)
      ? signupPaymentSubject(signupNames.get(s.id))
      : paymentSubject(s, names),
  })));
  // A refund agreement is one more line of the member's own plans; the subscription stays paid.
  const refunds = (attendance?.agreements ?? []).filter((a) => a.kind === 'refund').flatMap((a) => {
    const s = all.find((x) => x.plans.some((p) => p.id === a.planId));
    return s ? [{
      id: a.cancellationId + a.planId, amount: a.amount, method: a.method, paidOn: a.refundedOn, name: `Devolución · ${paymentSubject(s, names)}`,
    }] : [];
  });
  const signupRefunds = signups.filter((u) => u.agreement?.kind === 'refund').map((u) => ({
    id: `refund-${u.subscriptionId}`,
    amount: u.agreement.amount,
    method: u.agreement.method,
    paidOn: u.agreement.refundedOn,
    name: `Devolución · ${signupPaymentSubject(u.name)}`,
  }));
  const lines = [...payments, ...refunds, ...signupRefunds]
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  const waiting = loading || (personId && (list.status === 'loading'
    || (singleService && singles.status === 'loading')));
  const loadFailed = personId && (list.status === 'error' || singles.status === 'error');

  return (
    <>
      <section className="account__card account__section" aria-labelledby="account-subscriptions-title">
        <h2 className="heading-sm account__heading" id="account-subscriptions-title" ref={heading} tabIndex={-1}>Mis suscripciones</h2>
        {waiting && <p className="text-md account__text" role="status">Cargando…</p>}
        {loadFailed && (
          <p className="account__message" role="alert">{LOAD_FAILED}</p>
        )}
        {!waiting && !loadFailed && items.length === 0 && signups.length === 0 && (
          <p className="text-md account__text">{NO_SUBSCRIPTIONS}</p>
        )}
        {(items.length > 0 || signups.length > 0) && (
          <ul className="account__list">
            {items.map((s) => (
              <Request
                key={s.id}
                subscription={s}
                state={subscriptionState({ status: s.status, expiresAt: s.expiresAt, now })}
                names={names}
                attendance={attendance}
                now={now}
                onCancelled={async () => { await load(); heading.current?.focus(); }}
              />
            ))}
            {signups.map((u) => (
              <SingleClassSignup
                key={u.subscriptionId}
                signup={u}
                state={subscriptionState({ status: u.status, expiresAt: u.expiresAt, now })}
              />
            ))}
          </ul>
        )}
        <p className="text-md account__text account__note">{RENEW_NOTE}</p>
      </section>

      <section className="account__card account__section" aria-labelledby="account-payments-title">
        <h2 className="heading-sm account__heading" id="account-payments-title">Mis pagos</h2>
        {lines.length > 0 ? (
          <ul className="account__list">
            {lines.map((p) => (
              <li key={p.id} className="account__row-item">
                <span className="account__amount">{formatSoles(p.amount)}</span>
                <span className="account__what">
                  {`${METHOD_LABEL[p.method] ?? p.method} · ${formatDateOnlyOrNull(p.paidOn) ?? ''}`}
                  <span className="account__hint">{p.name}</span>
                </span>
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
