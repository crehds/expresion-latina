/**
 * One single class (S6, S7, S10, S12): its date, price and places, and its sign-ups. Before it
 * the admin confirms a pending payment or rejects the sign-up (the place is free at once), through
 * the same panels as Inscripciones. Once the class has started the sign-ups become "Quién vino":
 * the admin marks who did not come and copies the names. "Editar" opens the panel filled in.
 * "Postergar" and "Anular clase" ask for the reason (odd/tasks/single-class-rental-changes S1
 * S2); a cancelled class says what is still to agree with who paid, and is only restored. In a
 * cancelled or postponed class each person who paid has "Registrar acuerdo" or "Cambiar".
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import { Link, useLocation } from 'react-router-dom';

import {
  AdminPage, Button, DataTable, PageState, useAdminBar,
} from '../../../../components';
import useBack from '../../../../shared/navigation/useBack';
import { useCopyNames } from '../../../attendance/ui/MismatchList';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import useCoursesAdmin from '../../../catalog/composition/useCoursesAdmin';
import {
  CHANGE_AGREEMENT, REGISTER_AGREEMENT, RESTORE_IN_USE, reasonLine,
} from '../../../catalog/ui/coursesAdminCopy';
import useSubscriptionsAdmin from '../../../subscriptions/composition/useSubscriptionsAdmin';
import ConfirmPanel from '../../../subscriptions/ui/admin/ConfirmPanel';
import RejectPanel from '../../../subscriptions/ui/admin/RejectPanel';
import useSingleClassesAdmin from '../../composition/useSingleClassesAdmin';
import {
  formatContact, momentOf, placesLeft, signupCounts,
} from '../../domain/admin/classModel';
import ClassChangePanels from './ClassChangePanels';
import SignupAgreementPanel from './SignupAgreementPanel';
import SingleClassPanel from './SingleClassPanel';
import * as copy from './singleClassesCopy';
import useClassOptions from './useClassOptions';

import '../../../catalog/ui/css/course-detail.css';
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
  const coursesAdmin = useCoursesAdmin();
  const subscriptions = useSubscriptionsAdmin();
  const options = useClassOptions();
  const location = useLocation();
  const back = useBack({ to: '/admin/single-classes', label: copy.BACK_TO_LIST });
  const inBar = useAdminBar();
  const here = { back: { to: location.pathname + location.search, label: copy.BACK_TO_CLASS } };
  const [state, setState] = useState({ status: 'loading' });
  const [notice, setNotice] = useState(null);
  const [problem, setProblem] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState(null);
  const [agreeing, setAgreeing] = useState(null);

  const load = useCallback(async () => {
    const [klass, signups] = await Promise.all([admin.get(classId), admin.signups(classId)]);
    // Only a class that was cancelled or moved has agreements.
    const given = klass.ok && coursesAdmin
      && (klass.data.cancelledAt || klass.data.postponements.length > 0)
      ? await coursesAdmin.listAgreements() : { ok: true, data: [] };
    if (klass.ok && signups.ok && given.ok) {
      const agreements = new Map(given.data.map((a) => [a.signupId, a]));
      setState({
        status: 'ready',
        klass: klass.data,
        signups: signups.data
          .map((s) => ({ ...s, agreement: agreements.get(s.subscriptionId) ?? null })),
      });
    } else setState({ status: klass.code === 'NOT_FOUND' ? 'missing' : 'error' });
  }, [admin, coursesAdmin, classId]);

  useEffect(() => {
    if (admin) load();
  }, [admin, load]);

  const signups = state.signups ?? [];
  const confirmed = useMemo(() => signups.filter((s) => s.status === 'confirmed'), [signups]);
  const [copied, copyNames] = useCopyNames(
    confirmed.filter((s) => !s.agreement).map((s) => s.fullName),
  );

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
  const cancelled = Boolean(klass.cancelledAt);
  // A cancelled class was not given: it keeps its sign-ups, never an attendance.
  const started = !cancelled && moment.phase !== 'before';
  const moved = klass.postponements.at(-1);
  const counts = signupCounts(signups);
  const left = placesLeft(klass);

  // The panels read a subscription: the sign-up gives what they show (a single class has no plans).
  const rowOf = (signup) => ({
    id: signup.subscriptionId,
    personFullName: signup.fullName,
    amount: signup.amount,
    createdAt: signup.createdAt,
    plans: [],
  });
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

  const restore = async () => {
    setProblem(null);
    const result = await admin.restore(klass.id);
    if (!result.ok) {
      setProblem({
        [RESULT_CODES.IN_USE]: RESTORE_IN_USE, [RESULT_CODES.OVERLAP]: copy.RESTORE_OVERLAP,
      }[result.code] ?? copy.ACTION_ERROR);
    }
    await load();
  };

  const asked = { title: klass.name, plan: '' };
  // Under the state of a sign-up: what was agreed, what is missing or what they see.
  const stateLine = (signup) => {
    if (signup.agreement) {
      const line = cancelled ? copy.signupAgreementLine : copy.notGoingLine;
      return <span>{line(signup.agreement)}</span>;
    }
    if (signup.status === 'rejected') return <span className="single-classes__muted">{copy.FREED}</span>;
    if (!cancelled || !['pending', 'confirmed'].includes(signup.status)) return null;
    return signup.status === 'confirmed' && signup.paid > 0
      ? <span className="single-classes__to-agree">{copy.TO_AGREE}</span>
      : <span className="single-classes__muted">{copy.ONLY_TOLD}</span>;
  };
  const notGoing = <span className="single-classes__chip">{copy.NOT_GOING}</span>;
  const stateCell = (signup) => (
    <span className="single-classes__stack">
      {signup.agreement && !cancelled ? notGoing : (
        <span className={`single-classes__chip single-classes__chip--${signup.status}`}>
          {copy.STATE[signup.status] ?? signup.status}
        </span>
      )}
      {stateLine(signup)}
    </span>
  );
  const agreementButton = (signup) => {
    if (signup.agreement) {
      return (
        <Button
          aria-label={copy.changeAgreementLabel(signup.fullName)}
          onClick={() => setAgreeing(signup)}
        >
          {CHANGE_AGREEMENT}
        </Button>
      );
    }
    if (!(cancelled || moved) || signup.status !== 'confirmed' || !signup.paid) return null;
    return (
      <Button
        className={cancelled ? 'single-classes__agree' : undefined}
        aria-label={copy.recordAgreementLabel(signup.fullName)}
        onClick={() => setAgreeing(signup)}
      >
        {REGISTER_AGREEMENT}
      </Button>
    );
  };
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
            onClick={() => setConfirming(rowOf(signup))}
          >
            {copy.CONFIRM_PAYMENT}
          </Button>
          <Button
            aria-label={copy.rejectLabel(signup.fullName)}
            onClick={() => setRejecting(rowOf(signup))}
          >
            {copy.REJECT}
          </Button>
        </span>
      )) || agreementButton(signup),
    },
  ];
  const attendanceColumns = [
    { key: 'who', header: copy.ATTENDANCE_COLUMNS.who, render: (signup) => <Who signup={signup} state={here} /> },
    { key: 'contact', header: copy.ATTENDANCE_COLUMNS.contact, render: (signup) => <Contact signup={signup} /> },
    {
      key: 'attendance',
      header: copy.ATTENDANCE_COLUMNS.attendance,
      render: (signup) => {
        if (signup.agreement) return stateCell(signup);
        return signup.absent ? copy.ABSENT : copy.CAME;
      },
    },
    {
      key: 'mark',
      header: copy.ATTENDANCE_COLUMNS.mark,
      render: (signup) => (
        <span className="single-classes__row-actions">
          {!signup.agreement && (
            <button
              type="button"
              className="single-classes__open single-classes__toggle"
              aria-pressed={signup.absent}
              aria-label={copy.absenceLabel(signup.fullName)}
              onClick={() => toggleAbsence(signup)}
            >
              {copy.ABSENT}
            </button>
          )}
          {agreementButton(signup)}
        </span>
      ),
    },
  ];

  const edit = <Button onClick={() => setEditing(true)}>{copy.EDIT}</Button>;
  const changes = cancelled ? <Button onClick={restore}>{copy.RESTORE}</Button> : (
    <>
      <Button onClick={() => setChanging('postpone')}>{copy.POSTPONE}</Button>
      <Button onClick={() => setChanging('cancel')}>{copy.CANCEL_CLASS}</Button>
    </>
  );
  // A phone's top bar has room for one action: "Editar"; the others go in the page.
  const barActions = cancelled ? undefined : edit;
  const phaseText = {
    before: copy.PHASE_BEFORE, during: copy.PHASE_DURING, after: copy.PHASE_AFTER,
  }[moment.phase];
  return (
    <>
      {!inBar && <Link className="single-classes__back" to={back.to}>{`‹ ${back.label}`}</Link>}
      <AdminPage
        title={klass.name}
        back={back}
        actions={inBar ? barActions : (
          <>
            {changes}
            {!cancelled && edit}
          </>
        )}
      >
        <p className="single-classes__summary">
          <span className={cancelled ? 'course-classes__struck' : undefined}>
            {`${copy.detailDate(klass.day)} · ${klass.startsAt} a ${klass.endsAt}`}
          </span>
          <span className="single-classes__muted">{copy.priceLine(klass.genreName, klass.teacherName, klass.price)}</span>
        </p>
        <p className="single-classes__chips">
          {cancelled ? (
            <>
              <span className="single-classes__chip">{copy.CANCELLED}</span>
              <span className="single-classes__muted">{reasonLine(klass.cancelReason)}</span>
            </>
          ) : (
            <>
              <span className="single-classes__chip">{phaseText}</span>
              {moved && <span className="single-classes__chip">{copy.POSTPONED}</span>}
              {(started || !moved) && (
                <span className="single-classes__muted">
                  {started ? copy.absencesText(counts.absent) : copy.untilText(moment.daysUntil)}
                </span>
              )}
              {moved && <span className="single-classes__muted">{copy.beforeLine(moved)}</span>}
            </>
          )}
        </p>
        {inBar && <div className="single-classes__row-actions">{changes}</div>}
        {cancelled && (
          <div className={`single-classes__places${counts.paid ? ' single-classes__places--owed' : ''}`}>
            <span className="single-classes__places-head">{copy.owedHeadline(counts.paid, counts.agreed)}</span>
            <span>{copy.paidLine(counts.paid + counts.agreed, counts.agreed)}</span>
            <span className="single-classes__muted">{copy.unpaidLine(counts.unpaid)}</span>
          </div>
        )}
        {started && (
          <div className="single-classes__places">
            <span className="single-classes__places-head">{copy.confirmedPeople(klass.confirmed)}</span>
            {counts.expired > 0 && <span className="single-classes__muted">{copy.expiredLine(counts.expired)}</span>}
            <span className="single-classes__muted">{copy.PENDING_EXPIRES}</span>
          </div>
        )}
        {!started && !cancelled && (
          <div className="single-classes__places">
            <span className="single-classes__places-head">{copy.leftHeadline(left)}</span>
            <progress
              className="single-classes__bar"
              max={klass.places}
              value={Math.min(klass.taken, klass.places)}
              aria-label={copy.takenLine(klass)}
            />
            <span>{copy.takenLine(klass)}</span>
            <span className="single-classes__muted">{moved ? copy.POSTPONED_PLACES_NOTE : copy.PENDING_NOTE}</span>
          </div>
        )}
        {notice && <p className="single-classes__notice" role="status">{notice}</p>}
        {problem && <p className="admin-subscriptions__alert" role="alert">{problem}</p>}
        {started ? (
          <section className="single-classes__section" aria-labelledby="single-class-who-came">
            <div className="single-classes__section-head">
              <h3 className="heading-xs" id="single-class-who-came">{copy.WHO_CAME}</h3>
              <span className="single-classes__muted">{copy.whoCameSummary(counts.confirmed)}</span>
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
              <span className="single-classes__muted">{copy.signupsSummary(cancelled ? { ...counts, confirmed: confirmed.length, agreed: 0 } : counts)}</span>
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
        {coursesAdmin && (
          <ClassChangePanels
            klass={klass}
            paid={counts.paid}
            unpaid={counts.unpaid}
            roomName={options.roomName}
            changing={changing}
            admin={admin}
            coursesAdmin={coursesAdmin}
            onClose={() => setChanging(null)}
            onChanged={load}
          />
        )}
        {coursesAdmin && (
          <SignupAgreementPanel
            klass={klass}
            signup={agreeing}
            coursesAdmin={coursesAdmin}
            onClose={() => setAgreeing(null)}
            onChanged={load}
          />
        )}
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
