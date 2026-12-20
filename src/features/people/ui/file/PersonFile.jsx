/**
 * The admin's file of one person (S4, S5, S6, S10): who they are, their subscriptions with the
 * plan, the classes it covers, the state and what is paid; the payments of those subscriptions;
 * and, only for a person with an account, the membership as delivery 1 left it. The tab and the
 * new-subscription panel live in the address (`?tab=subscriptions|payments|pass|attendance`,
 * `?subscribe=1`).
 * Everything is read again after a change, so the screen shows what is stored.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import useBack from '../../../../shared/navigation/useBack';

import {
  AdminBar, AdminPage, Button, PageState, useAdminBar,
} from '../../../../components';
import formatPhone from '../../domain/phone';
import { todayInLima } from '../../../../shared/limaCalendar';
import BackendContext from '../../../../shared/backend/BackendContext';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { loadCoursesData, namedCourses } from '../../../catalog/ui/CoursesAdminData';
import useCourseAttendance from '../../../courseAttendance/composition/useCourseAttendance';
import { ATTENDANCE_TAB } from '../../../courseAttendance/ui/admin/adminAttendanceCopy';
import PersonAttendance from '../../../courseAttendance/ui/admin/PersonAttendance';
import NewSubscriptionPanel from '../../../subscriptions/ui/person/NewSubscriptionPanel';
import PossibleDuplicate from '../PossibleDuplicate';
import MembershipTab from './MembershipTab';
import {
  describeSubscription, openDiscounts, paymentRows, sellableCourses,
} from './personFileModel';
import { PaymentsTable, SubscriptionsTable } from './PersonTables';
import RecordPaymentPanel from './RecordPaymentPanel';

import './css/person-file.css';

const TABS = {
  subscriptions: 'Suscripciones', payments: 'Pagos', pass: 'Membresía', attendance: ATTENDANCE_TAB,
};
const initials = (name) => {
  const words = name.split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map((word) => word[0].toUpperCase()).join('');
};
const dash = (value) => (value && String(value).trim() ? value : '—');

export default function PersonFile({ personId }) {
  const { services } = useContext(BackendContext);
  const people = services?.peopleAdmin ?? null;
  const subscriptionsAdmin = services?.subscriptionsAdmin ?? null;
  const membership = services?.membership ?? null;
  const catalog = services?.catalog ?? null;
  const coursesAdmin = services?.coursesAdmin ?? null;
  const courseAttendance = useCourseAttendance();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const origin = useBack({ to: '/admin/people', label: 'Volver a personas' });
  const inBar = useAdminBar();
  const [state, setState] = useState({ phase: 'loading' });
  const [payTarget, setPayTarget] = useState(null);

  const read = useCallback(async () => {
    const [person, subs, catalogData, agreements] = await Promise.all([
      people.get(personId),
      subscriptionsAdmin.listDetails({ personId }),
      loadCoursesData(catalog, coursesAdmin),
      coursesAdmin.listAgreements(),
    ]);
    if (!person.ok && person.code === RESULT_CODES.NOT_FOUND) {
      setState({ phase: 'missing' });
      return;
    }
    if (!person.ok || !subs.ok || !catalogData.ok || !agreements.ok) {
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
        agreements: agreements.data,
        periods: periods.data,
      }
      : { phase: 'failed' });
  }, [people, subscriptionsAdmin, membership, catalog, coursesAdmin, personId]);

  useEffect(() => {
    if (people && subscriptionsAdmin && catalog && coursesAdmin) read();
  }, [people, subscriptionsAdmin, catalog, coursesAdmin, read]);

  const { data, subscriptions, agreements } = state;
  const named = useMemo(() => (data ? namedCourses(data) : []), [data]);
  const ctx = useMemo(() => ({
    courses: new Map(named.map((c) => [c.id, c.name])),
    cycles: new Map(named.flatMap((c) => c.cycles.map((cy) => [cy.id, cy]))),
    holidays: data?.holidays ?? [],
    // A partial plan's classes shift past a cancelled class it has no agreement for (S6 D1).
    cancellations: (data?.classCancellations ?? []).map((c) => ({
      id: c.id, courseId: c.course_id, date: c.date, startsAt: c.starts_at.slice(0, 5),
    })),
    agreements: agreements ?? [],
    now: new Date(),
  }), [named, data, agreements]);
  const rows = useMemo(
    () => (subscriptions ?? []).map((s) => describeSubscription(s, ctx)),
    [subscriptions, ctx],
  );
  const payments = useMemo(() => paymentRows(subscriptions ?? [], ctx), [subscriptions, ctx]);
  const discounts = useMemo(() => openDiscounts(subscriptions ?? [], ctx), [subscriptions, ctx]);

  if (!people || !subscriptionsAdmin || !catalog || !coursesAdmin) return null;

  const back = <Link className="button button--ghost button--md" to={origin.to}>{origin.label}</Link>;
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
    return (
      <AdminPage title="Persona" back={origin} actions={inBar ? undefined : back}>
        {states[state.phase]}
      </AdminPage>
    );
  }

  const { person, periods } = state;
  const tabs = [
    'subscriptions',
    'payments',
    ...(person.accountId && membership ? ['pass'] : []),
    ...(courseAttendance ? ['attendance'] : []),
  ];
  const asked = params.get('tab');
  const tab = tabs.includes(asked) ? asked : 'subscriptions';
  const change = (edit) => {
    const next = new URLSearchParams(params);
    edit(next);
    // Keeps the router state, so "Volver" still returns to where the user came from.
    setParams(next, { state: location.state });
  };
  const closePanel = () => change((next) => next.delete('subscribe'));

  const headingId = 'person-file-title';
  const subscribe = () => change((next) => next.set('subscribe', '1'));
  const subscribeButton = <Button variant="primary" data-creates onClick={subscribe}>Nueva suscripción</Button>;
  const account = person.accountId ? 'Con cuenta' : 'Sin cuenta';

  return (
    <section className="admin-page person-file" aria-labelledby={headingId}>
      {inBar ? (
        <AdminBar title={person.fullName} titleId={headingId} subtitle={account} back={origin}>
          {subscribeButton}
        </AdminBar>
      ) : (
        <Link className="person-file__back" to={origin.to}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
          {origin.label}
        </Link>
      )}
      <div className="person-file__head">
        <div className="person-file__who">
          <span className="person-file__avatar" aria-hidden="true">{initials(person.fullName)}</span>
          <div className="person-file__identity">
            {!inBar && <h2 className="heading-sm person-file__name" id={headingId}>{person.fullName}</h2>}
            <p className="person-file__account">
              <span className={`person-file__chip${person.accountId ? ' person-file__chip--violet' : ' person-file__chip--outline'}`}>
                {account}
              </span>
              {!person.accountId && <span className="person-file__muted">La registró el administrador</span>}
              {person.possibleDuplicate && (
                <PossibleDuplicate
                  personId={person.id}
                  personName={person.fullName}
                  state={{ back: { to: location.pathname + location.search, label: 'Volver a la ficha' } }}
                />
              )}
            </p>
          </div>
        </div>
        <div className="person-file__actions">
          <Link className="button button--secondary button--md" to={`/admin/people?edit=${person.id}&from=file`} state={location.state}>Editar</Link>
          {!inBar && subscribeButton}
        </div>
      </div>
      <div className="person-file__body">
        <dl className="person-file__details">
          <div>
            <dt>Teléfono</dt>
            <dd>{dash(formatPhone(person.phone))}</dd>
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
        <div className="person-file__tabs" role="tablist" aria-label="Secciones de la ficha">
          {tabs.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`person-tab-${key}`}
              className="person-file__tab"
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
          {tab === 'attendance' && (
            <PersonAttendance
              personName={person.fullName}
              subscriptions={subscriptions}
              data={data}
              named={named}
            />
          )}
          {tab === 'pass' && <MembershipTab person={person} periods={periods} reload={read} />}
        </div>
      </div>
      <NewSubscriptionPanel
        open={params.get('subscribe') === '1'}
        personId={person.id}
        personName={person.fullName}
        courses={sellableCourses(named, todayInLima(new Date()))}
        cycles={data.cycles}
        discounts={discounts}
        onUseDiscount={coursesAdmin.useDiscount}
        onClose={closePanel}
        onCreated={() => { closePanel(); read(); }}
      />
      <RecordPaymentPanel
        target={payTarget}
        onClose={() => setPayTarget(null)}
        onSaved={() => { setPayTarget(null); read(); }}
      />
    </section>
  );
}

PersonFile.propTypes = { personId: PropTypes.string.isRequired };
