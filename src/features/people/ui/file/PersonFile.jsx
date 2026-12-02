/**
 * The admin's file of one person (S4, S5, S6, S10): who they are, their subscriptions with the
 * plan, the classes it covers, the state and what is paid; the payments of those subscriptions;
 * and, only for a person with an account, the pase libre as delivery 1 left it. The tab and the
 * new-subscription panel live in the address (`?tab=subscriptions|payments|pass`, `?subscribe=1`).
 * Everything is read again after a change, so the screen shows what is stored.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import {
  AdminPage, Button, PageState,
} from '../../../../components';
import BackendContext from '../../../../shared/backend/BackendContext';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { loadCoursesData, namedCourses } from '../../../catalog/ui/CoursesAdminData';
import MemberPeriods from '../../../membership/ui/MemberPeriods';
import { ACTIVE, INACTIVE, paymentLine } from '../../../membership/ui/membershipCopy';
import NewSubscriptionPanel from '../../../subscriptions/ui/person/NewSubscriptionPanel';
import { describeSubscription, paymentRows } from './personFileModel';
import { PaymentsTable, SubscriptionsTable } from './PersonTables';
import RecordPaymentPanel from './RecordPaymentPanel';

import './css/person-file.css';

const TABS = {
  subscriptions: 'Suscripciones', payments: 'Pagos', pass: 'Pase libre',
};
const dash = (value) => (value && String(value).trim() ? value : '—');

export default function PersonFile({ personId }) {
  const { services } = useContext(BackendContext);
  const people = services?.peopleAdmin ?? null;
  const subscriptionsAdmin = services?.subscriptionsAdmin ?? null;
  const membership = services?.membership ?? null;
  const catalog = services?.catalog ?? null;
  const coursesAdmin = services?.coursesAdmin ?? null;
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState({ phase: 'loading' });
  const [payTarget, setPayTarget] = useState(null);

  const read = useCallback(async () => {
    const [person, subs, catalogData] = await Promise.all([
      people.get(personId),
      subscriptionsAdmin.listDetails({ personId }),
      loadCoursesData(catalog, coursesAdmin),
    ]);
    if (!person.ok && person.code === RESULT_CODES.NOT_FOUND) {
      setState({ phase: 'missing' });
      return;
    }
    if (!person.ok || !subs.ok || !catalogData.ok) {
      setState({ phase: 'failed' });
      return;
    }
    const periods = person.data.accountId && membership
      ? await membership.listPeriods(person.data.accountId) : { ok: true, data: [] };
    setState(periods.ok
      ? {
        phase: 'ready',
        person: person.data,
        subscriptions: subs.data,
        data: catalogData.data,
        periods: periods.data,
      }
      : { phase: 'failed' });
  }, [people, subscriptionsAdmin, membership, catalog, coursesAdmin, personId]);

  useEffect(() => {
    if (people && subscriptionsAdmin && catalog && coursesAdmin) read();
  }, [people, subscriptionsAdmin, catalog, coursesAdmin, read]);

  const { data, subscriptions } = state;
  const named = useMemo(() => (data ? namedCourses(data) : []), [data]);
  const ctx = useMemo(() => ({
    courses: new Map(named.map((c) => [c.id, c.name])),
    cycles: new Map(named.flatMap((c) => c.cycles.map((cy) => [cy.id, cy]))),
    holidays: data?.holidays ?? [],
    now: new Date(),
  }), [named, data]);
  const rows = useMemo(
    () => (subscriptions ?? []).map((s) => describeSubscription(s, ctx)),
    [subscriptions, ctx],
  );
  const payments = useMemo(() => paymentRows(subscriptions ?? [], ctx), [subscriptions, ctx]);

  if (!people || !subscriptionsAdmin || !catalog || !coursesAdmin) return null;

  const back = <Link className="button button--ghost button--md" to="/admin/people">Volver a personas</Link>;
  if (state.phase !== 'ready') {
    const states = {
      loading: <PageState kind="loading" message="Cargando la ficha…" />,
      missing: <PageState kind="empty" message="No encontramos a esa persona." />,
      failed: (
        <PageState
          kind="error"
          message="No pudimos cargar la ficha. Inténtalo de nuevo."
          onRetry={() => { setState({ phase: 'loading' }); read(); }}
        />
      ),
    };
    return <AdminPage title="Persona" actions={back}>{states[state.phase]}</AdminPage>;
  }

  const { person, periods } = state;
  const tabs = person.accountId && membership ? Object.keys(TABS) : ['subscriptions', 'payments'];
  const asked = params.get('tab');
  const tab = tabs.includes(asked) ? asked : 'subscriptions';
  const change = (edit) => {
    const next = new URLSearchParams(params);
    edit(next);
    setParams(next);
  };
  const closePanel = () => change((next) => next.delete('subscribe'));

  return (
    <AdminPage
      title={person.fullName}
      actions={(
        <>
          {back}
          <Link className="button button--secondary button--md" to={`/admin/people?edit=${person.id}`}>Editar datos</Link>
          <Button variant="primary" onClick={() => change((next) => next.set('subscribe', '1'))}>
            Nueva suscripción
          </Button>
        </>
      )}
    >
      <div className="person-file">
        <dl className="person-file__details">
          <div>
            <dt>Cuenta</dt>
            <dd>{person.accountId ? 'Con cuenta' : 'Sin cuenta'}</dd>
          </div>
          <div>
            <dt>Teléfono</dt>
            <dd>{dash(person.phone)}</dd>
          </div>
          <div>
            <dt>Correo</dt>
            <dd>{dash(person.email)}</dd>
          </div>
          <div>
            <dt>DNI</dt>
            <dd>{dash(person.dni)}</dd>
          </div>
          <div>
            <dt>Novedades y promociones</dt>
            <dd>{person.marketingGranted ? 'Acepta recibirlas' : 'No las recibe'}</dd>
          </div>
        </dl>
        <div className="person-file__tabs" role="tablist">
          {tabs.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`person-tab-${key}`}
              className="person-file__tab button button--ghost button--md"
              aria-selected={tab === key}
              aria-controls="person-tabpanel"
              onClick={() => change((next) => next.set('tab', key))}
            >
              {TABS[key]}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="person-tabpanel" aria-labelledby={`person-tab-${tab}`}>
          {tab === 'subscriptions' && (
            <SubscriptionsTable
              rows={rows}
              personId={person.id}
              onPay={(row) => setPayTarget({
                id: row.id,
                name: row.name,
                remaining: row.remaining,
              })}
            />
          )}
          {tab === 'payments' && <PaymentsTable rows={payments} />}
          {tab === 'pass' && (
            <>
              <p className="text-md">
                <strong>{person.isActive ? ACTIVE : INACTIVE}</strong>
                {' · '}
                {paymentLine(person)}
              </p>
              <MemberPeriods memberId={person.accountId} periods={periods} reload={read} />
            </>
          )}
        </div>
      </div>
      <NewSubscriptionPanel
        open={params.get('subscribe') === '1'}
        personId={person.id}
        courses={named.map((c) => ({ id: c.id, name: c.name }))}
        cycles={data.cycles}
        onClose={closePanel}
        onCreated={() => { closePanel(); read(); }}
      />
      <RecordPaymentPanel
        target={payTarget}
        onClose={() => setPayTarget(null)}
        onSaved={() => { setPayTarget(null); read(); }}
      />
    </AdminPage>
  );
}

PersonFile.propTypes = { personId: PropTypes.string.isRequired };
