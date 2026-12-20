/**
 * Inscripciones (S8): the requests people make on the web, filtered by state (`?status=`
 * pending | confirmed | rejected | expired; `?person=` limits them to one person). A pending one
 * is confirmed (with the payment and, if agreed, a plan adjustment) or rejected, with an optional
 * reason. Expired is computed from the stored expiry, so that filter merges `list` with
 * `listDetails`. After every write the list is read again.
 */
import {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import {
  AdminPage, Button, DataTable, PageState, RowActions, SegmentedControl,
} from '../../../../components';
import { formatDateOnlyOrNull } from '../../../../shared/dateOnly';
import { todayInLima } from '../../../../shared/limaCalendar';
import PossibleDuplicate from '../../../people/ui/PossibleDuplicate';
import useCoursesAdmin from '../../../catalog/composition/useCoursesAdmin';
import openDiscounts from '../../domain/openDiscounts';
import useSubscriptionsAdmin from '../../composition/useSubscriptionsAdmin';
import { METHOD_LABEL, STATE_LABEL, formatSoles } from '../subscriptionsCopy';
import ConfirmPanel from './ConfirmPanel';
import RejectPanel from './RejectPanel';
import {
  ALL_PEOPLE, COLUMNS, CONFIRM, DELETED_PERSON, EXPIRED_TEXT, FILTERS, FILTER_LEGEND, LOADING,
  LOAD_ERROR, NO_PRICE, ONLY_PERSON, REJECT, SINGLE_CLASS_TAG, SUBSCRIPTIONS_DESCRIPTION,
  SUBSCRIPTIONS_TITLE, WITHOUT_ACCOUNT, WITH_ACCOUNT, singleClassWhen,
} from './adminCopy';
import { askedOf, mergeSubscriptions } from './subscriptionRowsView';
import useCoursesCatalog from './useCoursesCatalog';

import '../../../../pages/Admin/css/admin-subscriptions.css';
import './css/single-class-rows.css';

const initials = (name) => (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
  .map((w) => w[0])
  .join('')
  .toUpperCase();
// "Transferencia" reads lower-cased in a sentence; an acronym ("QR") stays.
const inSentence = (label) => (label === label.toUpperCase() ? label : label.toLowerCase());
const limaDate = (instant) => formatDateOnlyOrNull(todayInLima(new Date(instant)));

// What the Estado column says once a request is decided or over.
function decision(row) {
  if (row.state === 'confirmed') {
    const paid = row.payments[0];
    if (!paid) return null;
    // Several payments have no single method or date: say how many.
    if (row.payments.length > 1) return `Pagó ${formatSoles(row.paidTotal)} en ${row.payments.length} pagos`;
    return `Pagó ${formatSoles(row.paidTotal)} por ${inSentence(METHOD_LABEL[paid.method] ?? paid.method)} el ${formatDateOnlyOrNull(paid.paidOn)}`;
  }
  if (row.state === 'rejected') return row.rejectionReason;
  return row.state === 'expired' ? EXPIRED_TEXT : null;
}

export default function SubscriptionsAdmin() {
  const admin = useSubscriptionsAdmin();
  const catalog = useCoursesCatalog();
  const coursesAdmin = useCoursesAdmin();
  const [owed, setOwed] = useState({ agreements: [], cancellations: [] });
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const fileState = {
    back: { to: location.pathname + location.search, label: 'Volver a inscripciones' },
  };
  const person = params.get('person');
  const status = FILTERS.some((f) => f.value === params.get('status')) ? params.get('status') : 'pending';
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [rejecting, setRejecting] = useState(null);

  const load = useCallback(async () => {
    setFailed(false);
    const query = person ? { personId: person } : {};
    const [list, details] = await Promise.all([admin.list(query), admin.listDetails(query)]);
    if (list.ok && details.ok) setRows(mergeSubscriptions(list.data, details.data, new Date()));
    else setFailed(true);
  }, [admin, person]);

  useEffect(() => {
    if (admin) load();
  }, [admin, load]);

  // The discounts for cancelled classes; if they cannot be read the screen works without them.
  const loadOwed = useCallback(async () => {
    if (!coursesAdmin?.listAgreements || !coursesAdmin.listCancellations) return;
    const [agreements, cancellations] = await Promise.all([
      coursesAdmin.listAgreements(), coursesAdmin.listCancellations(),
    ]);
    setOwed(agreements.ok && cancellations.ok
      ? { agreements: agreements.data, cancellations: cancellations.data }
      : { agreements: [], cancellations: [] });
  }, [coursesAdmin]);
  useEffect(() => { loadOwed(); }, [loadOwed]);

  const asked = useMemo(() => (row) => (row.origin === 'single'
    ? { title: row.singleClassName, plan: singleClassWhen(row) }
    : askedOf(row, catalog.courses, catalog.holidays)), [catalog]);

  if (!admin) return null;
  if (failed || catalog.status === 'error' || !rows || catalog.status === 'loading') {
    return (
      <AdminPage title={SUBSCRIPTIONS_TITLE}>
        {failed || catalog.status === 'error'
          ? <PageState kind="error" message={LOAD_ERROR} onRetry={() => { load(); catalog.reload(); }} />
          : <PageState kind="loading" message={LOADING} />}
      </AdminPage>
    );
  }

  const current = FILTERS.find((f) => f.value === status);
  const shown = rows.filter((row) => row.state === status);
  const reload = async () => { await load(); };
  const setStatus = (value) => {
    const next = new URLSearchParams(params);
    next.set('status', value);
    setParams(next, { replace: true });
  };

  const onConfirm = async (request, discount) => {
    const result = await admin.confirm(request);
    // A request that expired meanwhile is no longer pending: show the list as it is.
    if (result.ok || result.code === 'EXPIRED') await reload();
    if (!result.ok) return result;
    // Two calls, not one transaction: if the second fails the discount stays open.
    const used = discount
      ? await coursesAdmin.useDiscount({ agreementId: discount.id, subscriptionId: request.id })
      : null;
    loadOwed();
    if (used && !used.ok) return { ok: true, discountPending: true };
    setConfirming(null);
    return result;
  };
  // Retrying the discount of a request that was confirmed: a success is a normal success.
  const onUseDiscount = async (ids) => {
    const used = await coursesAdmin.useDiscount(ids);
    if (used.ok) {
      loadOwed();
      setConfirming(null);
    }
    return used;
  };
  const onReject = async (row, reason) => {
    const result = await admin.reject(row.id, reason);
    if (result.ok) {
      setRejecting(null);
      await reload();
    }
    return result;
  };

  const columns = [
    {
      key: 'who',
      header: COLUMNS.who,
      render: (row) => (
        <span className="admin-subscriptions__who">
          <span className="admin-subscriptions__avatar" aria-hidden="true">{initials(row.personFullName)}</span>
          <span className="admin-subscriptions__person">
            {row.personId
              ? (
                <Link
                  className="admin-subscriptions__name"
                  to={`/admin/people/${row.personId}`}
                  state={fileState}
                >
                  {row.personFullName ?? DELETED_PERSON}
                </Link>
              )
              : <span className="admin-subscriptions__name">{DELETED_PERSON}</span>}
            {row.personId && (
              <span className="admin-subscriptions__meta">
                <span className="admin-subscriptions__account">
                  {row.hasAccount ? WITH_ACCOUNT : WITHOUT_ACCOUNT}
                </span>
                {row.possibleDuplicate && (
                  <PossibleDuplicate
                    personId={row.personId}
                    personName={row.personFullName ?? DELETED_PERSON}
                    state={fileState}
                  />
                )}
              </span>
            )}
          </span>
        </span>
      ),
    },
    {
      key: 'asked',
      header: COLUMNS.asked,
      render: (row) => {
        const { title, plan } = asked(row);
        return (
          <span className="admin-subscriptions__asked">
            <span className="admin-subscriptions__strong">{title}</span>
            {plan && <span className="field__hint">{plan}</span>}
            {row.origin === 'single' && <span className="admin-subscriptions__tag">{SINGLE_CLASS_TAG}</span>}
          </span>
        );
      },
    },
    {
      key: 'price',
      header: COLUMNS.price,
      align: 'end',
      render: (row) => (row.amount === null
        ? <span className="field__hint">{NO_PRICE}</span>
        : <span className="admin-subscriptions__price">{formatSoles(row.amount)}</span>),
    },
    status === 'pending'
      ? {
        key: 'since',
        header: COLUMNS.since,
        render: (row) => (
          <span className="admin-subscriptions__asked">
            <span>{limaDate(row.createdAt)}</span>
            <span className="admin-subscriptions__chip admin-subscriptions__chip--pending">{STATE_LABEL.pending}</span>
          </span>
        ),
      }
      : {
        key: 'state',
        header: COLUMNS.state,
        render: (row) => (
          <span className="admin-subscriptions__asked">
            <span className={`admin-subscriptions__chip admin-subscriptions__chip--${row.state}`}>{STATE_LABEL[row.state]}</span>
            {decision(row) && <span className="field__hint">{decision(row)}</span>}
          </span>
        ),
      },
    ...(status === 'pending' ? [{
      key: 'actions',
      header: COLUMNS.actions,
      align: 'end',
      render: (row) => (
        <RowActions>
          <Button size="sm" aria-label={`${CONFIRM} ${row.personFullName ?? DELETED_PERSON}`} onClick={() => setConfirming(row)}>{CONFIRM}</Button>
          <Button size="sm" variant="ghost" className="admin-subscriptions__reject" aria-label={`${REJECT} ${row.personFullName ?? DELETED_PERSON}`} onClick={() => setRejecting(row)}>{REJECT}</Button>
        </RowActions>
      ),
    }] : []),
  ];

  return (
    <AdminPage title={SUBSCRIPTIONS_TITLE} description={SUBSCRIPTIONS_DESCRIPTION}>
      <div className="admin-subscriptions__filter">
        <SegmentedControl
          legend={FILTER_LEGEND}
          options={FILTERS.map(({ value, label }) => ({ value, label }))}
          value={status}
          onChange={setStatus}
        />
      </div>
      {person && (
        <p className="text-md">
          {`${ONLY_PERSON} ${rows[0]?.personFullName ?? ''}. `}
          <Link to={`/admin/subscriptions?status=${status}`}>{ALL_PEOPLE}</Link>
        </p>
      )}
      {shown.length === 0
        ? <PageState kind="empty" message={current.empty} />
        : (
          <DataTable
            stacked
            caption={current.title}
            columns={columns}
            rows={shown}
            rowKey={(row) => row.id}
            emptyMessage={current.empty}
          />
        )}
      <ConfirmPanel
        row={confirming}
        asked={confirming ? asked(confirming) : undefined}
        discounts={confirming ? openDiscounts(
          rows.filter((r) => r.personId && r.personId === confirming.personId),
          owed,
        ) : []}
        onConfirm={onConfirm}
        onUseDiscount={onUseDiscount}
        onClose={() => setConfirming(null)}
      />
      <RejectPanel
        row={rejecting}
        asked={rejecting ? asked(rejecting) : undefined}
        onReject={onReject}
        onClose={() => setRejecting(null)}
      />
    </AdminPage>
  );
}
