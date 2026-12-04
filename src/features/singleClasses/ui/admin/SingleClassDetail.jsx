/**
 * One single class (S6, S7, S10, S12): its date, price and places, and its sign-ups. Before it
 * the admin confirms a pending payment or rejects the sign-up (the place is free at once), through
 * the same panels as Inscripciones. Once the class has started the sign-ups become "Quién vino":
 * the admin marks who did not come and copies the names. "Editar" opens the panel filled in.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import { Link, useLocation } from 'react-router-dom';

import {
  AdminPage, Button, DataTable, PageState,
} from '../../../../components';
import useBack from '../../../../shared/navigation/useBack';
import { useCopyNames } from '../../../attendance/ui/MismatchList';
import useSubscriptionsAdmin from '../../../subscriptions/composition/useSubscriptionsAdmin';
import ConfirmPanel from '../../../subscriptions/ui/admin/ConfirmPanel';
import RejectPanel from '../../../subscriptions/ui/admin/RejectPanel';
import useSingleClassesAdmin from '../../composition/useSingleClassesAdmin';
import {
  formatContact, momentOf, placesLeft, signupCounts,
} from '../../domain/admin/classModel';
import SingleClassPanel from './SingleClassPanel';
import * as copy from './singleClassesCopy';
import useClassOptions from './useClassOptions';

import '../../../../pages/Admin/css/admin-subscriptions.css';
import './css/single-classes-admin.css';

const initials = (name) => (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
  .map((w) => w[0])
  .join('')
  .toUpperCase();

function Who({ signup, state, children = null }) {
  return (
    <span className="admin-subscriptions__who">
      <span className="admin-subscriptions__avatar" aria-hidden="true">{initials(signup.fullName)}</span>
      <span className="single-classes__stack">
        <Link className="admin-subscriptions__name" to={`/admin/people/${signup.personId}`} state={state}>
          {signup.fullName}
        </Link>
        {children && <span className="single-classes__tags">{children}</span>}
      </span>
    </span>
  );
}

Who.propTypes = {
  signup: PropTypes.shape({ personId: PropTypes.string, fullName: PropTypes.string }).isRequired,
  state: PropTypes.shape({ back: PropTypes.shape({}) }).isRequired,
  children: PropTypes.node,
};

function Contact({ signup }) {
  return (
    <span className="single-classes__stack">
      <span>{formatContact(signup.contact)}</span>
      <span className="single-classes__muted">{copy.CONTACT_KIND[signup.kind]}</span>
    </span>
  );
}

Contact.propTypes = {
  signup: PropTypes.shape({ contact: PropTypes.string, kind: PropTypes.string }).isRequired,
};

export default function SingleClassDetail({ classId }) {
  const admin = useSingleClassesAdmin();
  const subscriptions = useSubscriptionsAdmin();
  const options = useClassOptions();
  const location = useLocation();
  const back = useBack({ to: '/admin/single-classes', label: copy.BACK_TO_LIST });
  const here = { back: { to: location.pathname + location.search, label: copy.BACK_TO_CLASS } };
  const [state, setState] = useState({ status: 'loading' });
  const [notice, setNotice] = useState(null);
  const [problem, setProblem] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const [klass, signups] = await Promise.all([admin.get(classId), admin.signups(classId)]);
    if (klass.ok && signups.ok) setState({ status: 'ready', klass: klass.data, signups: signups.data });
    else setState({ status: klass.code === 'NOT_FOUND' ? 'missing' : 'error' });
  }, [admin, classId]);

  useEffect(() => {
    if (admin) load();
  }, [admin, load]);

  const signups = state.signups ?? [];
  const confirmed = useMemo(() => signups.filter((s) => s.status === 'confirmed'), [signups]);
  const [copied, copyNames] = useCopyNames(confirmed.map((s) => s.fullName));

  if (!admin) return null;
  if (state.status !== 'ready') {
    let message = copy.DETAIL_ERROR;
    if (state.status === 'missing') message = copy.BACK_NOT_FOUND;
    return (
      <AdminPage title={copy.LIST_TITLE}>
        {state.status === 'loading'
          ? <PageState kind="loading" message={copy.LOADING} />
          : <PageState kind="error" message={message} onRetry={state.status === 'error' ? load : undefined} />}
      </AdminPage>
    );
  }

  const { klass } = state;
  const moment = momentOf(klass, new Date());
  const started = moment.phase !== 'before';
  const counts = signupCounts(signups);
  const left = placesLeft(klass);

  // The panels read a subscription (its date and amount); the sign-up row has neither.
  const openPanel = (setRow) => async (signup) => {
    setProblem(null);
    const result = await subscriptions.listDetails({ personId: signup.personId });
    const detail = result.ok ? result.data.find((d) => d.id === signup.subscriptionId) : null;
    if (!detail) {
      setProblem(copy.PEOPLE_ERROR);
      return;
    }
    setRow({ ...detail, personFullName: signup.fullName });
  };
  const onConfirm = async (request) => {
    const result = await subscriptions.confirm(request);
    // A request that expired meanwhile is no longer pending: show the class as it is.
    if (result.ok || result.code === 'EXPIRED') await load();
    if (result.ok) {
      setConfirming(null);
      setNotice(null);
    }
    return result;
  };
  const onReject = async (row, reason) => {
    const result = await subscriptions.reject(row.id, reason);
    if (result.ok) {
      setRejecting(null);
      setNotice(copy.rejectedNotice(row.personFullName));
      await load();
    }
    return result;
  };
  const toggleAbsence = async (signup) => {
    setProblem(null);
    const result = await (signup.absent
      ? admin.clearAbsence(signup.subscriptionId)
      : admin.markAbsence(signup.subscriptionId));
    if (!result.ok) setProblem(copy.ACTION_ERROR);
    await load();
  };
  const onSave = async (fields) => {
    const result = await admin.save(fields);
    if (result.ok) {
      setEditing(false);
      await load();
    }
    return result;
  };

  const asked = { title: klass.name, plan: '' };
  const stateCell = (signup) => (
    <span className="single-classes__stack">
      <span className={`single-classes__chip single-classes__chip--${signup.status}`}>
        {copy.STATE[signup.status] ?? signup.status}
      </span>
      {signup.status === 'rejected' && <span className="single-classes__muted">{copy.FREED}</span>}
    </span>
  );
  const signupColumns = [
    {
      key: 'who',
      header: copy.SIGNUP_COLUMNS.who,
      render: (signup) => (
        <Who signup={signup} state={here}>
          <span className="single-classes__muted">
            {signup.hasAccount ? copy.WITH_ACCOUNT : copy.WITHOUT_ACCOUNT}
          </span>
          {signup.possibleDuplicate && (
            <>
              <span className="single-classes__chip single-classes__chip--warn">{copy.DUPLICATE}</span>
              <Link
                to={`/admin/people/${signup.personId}/merge`}
                state={here}
                aria-label={copy.reviewLabel(signup.fullName)}
              >
                {copy.REVIEW}
              </Link>
            </>
          )}
        </Who>
      ),
    },
    { key: 'contact', header: copy.SIGNUP_COLUMNS.contact, render: (signup) => <Contact signup={signup} /> },
    { key: 'state', header: copy.SIGNUP_COLUMNS.state, render: stateCell },
    {
      key: 'actions',
      header: copy.SIGNUP_COLUMNS.actions,
      render: (signup) => (signup.status === 'pending' && (
        <span className="single-classes__row-actions">
          <Button
            aria-label={copy.confirmLabel(signup.fullName)}
            onClick={() => openPanel(setConfirming)(signup)}
          >
            {copy.CONFIRM_PAYMENT}
          </Button>
          <Button
            aria-label={copy.rejectLabel(signup.fullName)}
            onClick={() => openPanel(setRejecting)(signup)}
          >
            {copy.REJECT}
          </Button>
        </span>
      )) || null,
    },
  ];
  const attendanceColumns = [
    { key: 'who', header: copy.ATTENDANCE_COLUMNS.who, render: (signup) => <Who signup={signup} state={here} /> },
    { key: 'contact', header: copy.ATTENDANCE_COLUMNS.contact, render: (signup) => <Contact signup={signup} /> },
    {
      key: 'attendance',
      header: copy.ATTENDANCE_COLUMNS.attendance,
      render: (signup) => (signup.absent ? copy.ABSENT : copy.CAME),
    },
    {
      key: 'mark',
      header: copy.ATTENDANCE_COLUMNS.mark,
      render: (signup) => (
        <button
          type="button"
          className="single-classes__open single-classes__toggle"
          aria-pressed={signup.absent}
          aria-label={copy.absenceLabel(signup.fullName)}
          onClick={() => toggleAbsence(signup)}
        >
          {copy.ABSENT}
        </button>
      ),
    },
  ];

  const phaseText = {
    before: copy.PHASE_BEFORE, during: copy.PHASE_DURING, after: copy.PHASE_AFTER,
  }[moment.phase];
  return (
    <>
      <Link className="single-classes__back" to={back.to}>{`‹ ${back.label}`}</Link>
      <AdminPage
        title={klass.name}
        actions={<Button onClick={() => setEditing(true)}>{copy.EDIT}</Button>}
      >
        <p className="single-classes__summary">
          <span>{`${copy.detailDate(klass.day)} · ${klass.startsAt} a ${klass.endsAt}`}</span>
          <span className="single-classes__muted">{copy.priceLine(klass.genreName, klass.teacherName, klass.price)}</span>
        </p>
        <p className="single-classes__chips">
          <span className="single-classes__chip">{phaseText}</span>
          <span className="single-classes__muted">
            {moment.phase === 'before' ? copy.untilText(moment.daysUntil) : copy.absencesText(counts.absent)}
          </span>
        </p>
        {started ? (
          <div className="single-classes__places">
            <span className="single-classes__places-head">{copy.confirmedPeople(klass.confirmed)}</span>
            {counts.expired > 0 && <span className="single-classes__muted">{copy.expiredLine(counts.expired)}</span>}
            <span className="single-classes__muted">{copy.PENDING_EXPIRES}</span>
          </div>
        ) : (
          <div className="single-classes__places">
            <span className="single-classes__places-head">{copy.leftHeadline(left)}</span>
            <progress
              className="single-classes__bar"
              max={klass.places}
              value={Math.min(klass.taken, klass.places)}
              aria-label={copy.takenLine(klass)}
            />
            <span>{copy.takenLine(klass)}</span>
            <span className="single-classes__muted">{copy.PENDING_NOTE}</span>
          </div>
        )}
        {notice && <p className="single-classes__notice" role="status">{notice}</p>}
        {problem && <p className="admin-subscriptions__alert" role="alert">{problem}</p>}
        {started ? (
          <section className="single-classes__section" aria-labelledby="single-class-who-came">
            <div className="single-classes__section-head">
              <h3 className="heading-xs" id="single-class-who-came">{copy.WHO_CAME}</h3>
              <span className="single-classes__muted">{copy.whoCameSummary(confirmed.length)}</span>
              <span role="status">{copied}</span>
              <Button onClick={copyNames}>{copy.COPY_NAMES}</Button>
            </div>
            <p className="single-classes__muted">{copy.ATTENDANCE_HINT}</p>
            <DataTable
              stacked
              caption={copy.ATTENDANCE_CAPTION}
              columns={attendanceColumns}
              rows={confirmed}
              rowKey={(row) => row.subscriptionId}
              emptyMessage={copy.ATTENDANCE_EMPTY}
            />
            {counts.expired > 0 && <p className="single-classes__foot">{copy.expiredFoot(counts.expired)}</p>}
          </section>
        ) : (
          <section className="single-classes__section" aria-labelledby="single-class-signups">
            <div className="single-classes__section-head">
              <h3 className="heading-xs" id="single-class-signups">{copy.SIGNUPS_TITLE}</h3>
              <span className="single-classes__muted">{copy.signupsSummary(counts)}</span>
            </div>
            <DataTable
              stacked
              caption={copy.SIGNUPS_CAPTION}
              columns={signupColumns}
              rows={signups}
              rowKey={(row) => row.subscriptionId}
              emptyMessage={copy.SIGNUPS_EMPTY}
            />
          </section>
        )}
        <ConfirmPanel
          row={confirming}
          asked={asked}
          onConfirm={onConfirm}
          onClose={() => setConfirming(null)}
        />
        <RejectPanel
          row={rejecting}
          asked={asked}
          onReject={onReject}
          onClose={() => setRejecting(null)}
        />
        <SingleClassPanel
          open={editing}
          klass={klass}
          genres={options.genres}
          teachers={options.teachers}
          holidays={options.holidays}
          admin={admin}
          onSave={onSave}
          onClose={() => setEditing(false)}
        />
      </AdminPage>
    </>
  );
}

SingleClassDetail.propTypes = { classId: PropTypes.string.isRequired };
