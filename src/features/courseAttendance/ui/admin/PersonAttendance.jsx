/**
 * The "Asistencia" tab of a person's file (odd/tasks/business-model-d4-attendance S2, S3, S5): for
 * each plan of their confirmed subscriptions, its classes with their states, the make-ups used and
 * the absences still to recover, with "Registrar recuperación" and, on a recovered absence,
 * "Quitar recuperación" after a confirmation. Plan attendance comes from `planAttendance`; the
 * absences and make-ups are read again after every change.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useMemo, useState,
} from 'react';

import { Button, DataTable, PageState } from '../../../../components';
import { cycleMonth } from '../../../catalog/domain/monthRows';
import { monthLabel } from '../../../catalog/ui/coursesAdminCopy';
import {
  classDateText, monthName, planText, scheduleText,
} from '../../../subscriptions/ui/person/personCopy';
import { subjectOf } from '../../../people/ui/file/personFileModel';
import useCourseAttendance from '../../composition/useCourseAttendance';
import planAttendance from '../../domain/planAttendance';
import {
  CLASS_STATE_LABEL, classDay, makeupUsageLine, recoveredLine,
} from '../courseAttendanceCopy';
import MakeupPanel from './MakeupPanel';
import {
  ATTENDANCE_ERROR, COLUMN_CLASS, COLUMN_SCHEDULE, COLUMN_STATE, CONFIRM_REMOVE, FULL_PLAN_NOTE,
  KEEP_MAKEUP, LOADING_ATTENDANCE, NO_MAKEUPS_LEFT, NO_PLANS, NO_UNRECOVERED, PLAN_TABLE,
  REGISTER_MAKEUP, REMOVE_MAKEUP, REMOVE_QUESTION, absenceLine, limitLine, planHeading,
  recoverUntil, removeMakeupLabel, makeupRefusal, noAttendanceYet, shortDay,
} from './adminAttendanceCopy';

import './css/course-attendance-admin.css';

const hhmm = (time) => time.slice(0, 5);

/** "Recuperada el …" with the control that removes the make-up, asked first. */
function RecoveredState({ row, makeup, onRemove }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const remove = async () => {
    setBusy(true);
    setMessage('');
    const result = await onRemove(makeup.id);
    if (!result.ok) setMessage(makeupRefusal(result.code));
    setBusy(false);
  };

  return (
    <div className="person-attendance__state">
      <span className="att-tag att-tag--violet">{recoveredLine(row.recoveredOn)}</span>
      {message && <p className="person-attendance__error" role="alert">{message}</p>}
      {!asking && (
        <Button size="sm" onClick={() => setAsking(true)} aria-label={removeMakeupLabel(classDay(row.date))}>
          {REMOVE_MAKEUP}
        </Button>
      )}
      {asking && (
        <div className="person-attendance__confirm" role="group" aria-label={REMOVE_QUESTION}>
          <p>{REMOVE_QUESTION}</p>
          <Button variant="primary" size="sm" disabled={busy} onClick={remove}>{CONFIRM_REMOVE}</Button>
          <Button size="sm" disabled={busy} onClick={() => { setAsking(false); setMessage(''); }}>
            {KEEP_MAKEUP}
          </Button>
        </div>
      )}
    </div>
  );
}

RecoveredState.propTypes = {
  row: PropTypes.shape({
    date: PropTypes.string, recoveredOn: PropTypes.shape({ date: PropTypes.string }),
  }).isRequired,
  makeup: PropTypes.shape({ id: PropTypes.string }).isRequired,
  onRemove: PropTypes.func.isRequired,
};

const TAG = { attended: ' att-tag--violet', absent: ' att-tag--amber' };

function PlanBlock({
  entry, withCourse, onRemove, onRegister,
}) {
  const {
    plan, name, cycle, attendance,
  } = entry;
  const { usage, unrecovered, classes } = attendance;
  const columns = [
    { key: 'day', header: COLUMN_CLASS, render: (row) => classDateText(row.date) },
    { key: 'time', header: COLUMN_SCHEDULE, render: (row) => `${row.startsAt} a ${row.endsAt}` },
    {
      key: 'state',
      header: COLUMN_STATE,
      render: (row) => {
        if (!row.recoveredOn) {
          return <span className={`att-tag${TAG[row.state] ?? ''}`}>{CLASS_STATE_LABEL[row.state]}</span>;
        }
        const makeup = attendance.makeups.find((m) => (
          m.missedDate === row.date && m.missedStartsAt === row.startsAt));
        return <RecoveredState row={row} makeup={makeup} onRemove={onRemove} />;
      },
    },
  ];
  const absences = classes.filter((c) => c.state === 'absent');
  const canRegister = usage.applies && unrecovered.length > 0 && usage.remaining > 0;
  const heading = planHeading(planText(plan), monthLabel(cycleMonth(cycle)));
  const schedule = scheduleText(cycle.slots);
  // The footer's sentences, as the mockup orders them: each absence, then the deadline or limit.
  const sentences = usage.applies ? [
    ...absences.map((row) => absenceLine(
      shortDay(row.date),
      row.recoveredOn && classDay(row.recoveredOn.date),
    )),
    ...(canRegister && cycle.endsOn ? [recoverUntil(cycle.endsOn)] : []),
    ...(unrecovered.length > 0 && !canRegister
      ? [limitLine(monthName(cycle.startsOn), shortDay(unrecovered[0].date))] : []),
  ] : [FULL_PLAN_NOTE];

  return (
    <div className="person-attendance__block">
      <span className="att-muted">{withCourse ? `${heading} · ${name}` : heading}</span>
      {schedule && (
        <span className="att-muted person-attendance__schedule">
          {`${schedule.charAt(0).toUpperCase()}${schedule.slice(1)}`}
        </span>
      )}
      <DataTable
        caption={PLAN_TABLE}
        columns={columns}
        rows={classes}
        rowKey={(row) => `${row.date} ${row.startsAt}`}
        emptyMessage={NO_PLANS}
      />
      <div className="person-attendance__foot">
        <div className="person-attendance__foot-text">
          <span className="person-attendance__usage">{makeupUsageLine(usage)}</span>
          {sentences.length > 0 && <span className="att-muted">{sentences.join(' ')}</span>}
        </div>
        {canRegister && <Button variant="primary" onClick={() => onRegister(entry)}>{REGISTER_MAKEUP}</Button>}
        {usage.applies && unrecovered.length === 0 && <span className="att-muted">{NO_UNRECOVERED}</span>}
        {usage.applies && unrecovered.length > 0 && !canRegister && (
          <span className="att-muted">{NO_MAKEUPS_LEFT}</span>
        )}
      </div>
    </div>
  );
}

// One subscription: its title, then each plan with attendance as a table, and each plan with none
// yet (no absence marked, so none recovered) as one line.
function SubscriptionCard({
  title, entries, onRemove, onRegister,
}) {
  return (
    <section className="person-attendance__plan" aria-label={title}>
      <div className="person-attendance__head">
        <h3 className="heading-xs">{title}</h3>
      </div>
      {entries.map((entry) => (
        entry.hasAttendance ? (
          <PlanBlock
            key={entry.plan.id}
            entry={entry}
            withCourse={entries.length > 1}
            onRemove={onRemove}
            onRegister={onRegister}
          />
        ) : (
          <span className="att-muted person-attendance__none" key={entry.plan.id}>
            {noAttendanceYet(entry.name, entry.attendance.classes.length)}
          </span>
        )
      ))}
    </section>
  );
}

const entryShape = PropTypes.shape({
  plan: PropTypes.shape({ id: PropTypes.string }),
  name: PropTypes.string,
  cycle: PropTypes.shape({
    startsOn: PropTypes.string,
    endsOn: PropTypes.string,
    slots: PropTypes.arrayOf(PropTypes.shape({})),
  }),
  attendance: PropTypes.shape({
    usage: PropTypes.shape({ applies: PropTypes.bool, remaining: PropTypes.number }),
    unrecovered: PropTypes.arrayOf(PropTypes.shape({ date: PropTypes.string })),
    classes: PropTypes.arrayOf(PropTypes.shape({})),
    makeups: PropTypes.arrayOf(PropTypes.shape({})),
  }),
});

PlanBlock.propTypes = {
  entry: entryShape.isRequired,
  withCourse: PropTypes.bool.isRequired,
  onRemove: PropTypes.func.isRequired,
  onRegister: PropTypes.func.isRequired,
};

SubscriptionCard.propTypes = {
  title: PropTypes.string.isRequired,
  entries: PropTypes.arrayOf(entryShape).isRequired,
  onRemove: PropTypes.func.isRequired,
  onRegister: PropTypes.func.isRequired,
};

/** `subscriptions` are the person's (`listDetails`); `data` and `named` the courses catalog. */
export default function PersonAttendance({
  personName, subscriptions, data, named,
}) {
  const service = useCourseAttendance();
  const [state, setState] = useState({ phase: 'loading' });
  const [target, setTarget] = useState(null);
  const confirmed = useMemo(() => subscriptions.filter((s) => s.status === 'confirmed'), [subscriptions]);
  const planKey = confirmed.flatMap((s) => s.plans).map((p) => p.id).join(',');

  const load = useCallback(async () => {
    const result = await service.forPlans(planKey ? planKey.split(',') : []);
    setState(result.ok ? { phase: 'ready', ...result.data } : { phase: 'failed' });
  }, [service, planKey]);

  useEffect(() => { load(); }, [load]);

  // Each confirmed subscription with the attendance of its plans, as `planAttendance` computes it.
  const cards = useMemo(() => {
    if (state.phase !== 'ready') return [];
    const now = new Date();
    const names = new Map(named.map((c) => [c.id, c.name]));
    return confirmed.map((sub) => ({
      id: sub.id,
      title: subjectOf(sub, { courses: names }),
      entries: sub.plans.flatMap((plan) => {
        const course = named.find((c) => c.id === plan.courseId);
        const cycle = course?.cycles.find((c) => c.id === plan.cycleId);
        const attendance = planAttendance({
          plan,
          cycle,
          courseEndsOn: course?.endsOn ?? null,
          holidays: data.holidays,
          cancelled: (data.classCancellations ?? [])
            .filter((c) => c.course_id === plan.courseId)
            .map((c) => ({ id: c.id, date: c.date, startsAt: hhmm(c.starts_at) })),
          agreements: state.agreements ?? [],
          absences: state.absences.filter((a) => a.planId === plan.id),
          makeups: state.makeups.filter((m) => m.planId === plan.id),
          now,
        });
        if (!attendance) return [];
        const hasAttendance = attendance.classes.some((c) => c.state === 'absent');
        return [{
          plan, name: course.name, cycle, attendance, hasAttendance,
        }];
      }),
    })).filter((card) => card.entries.length > 0);
  }, [state, confirmed, named, data]);

  if (!service) return null;
  if (state.phase === 'failed') {
    return <PageState kind="error" message={ATTENDANCE_ERROR} onRetry={() => { setState({ phase: 'loading' }); load(); }} />;
  }
  if (state.phase === 'loading') return <PageState kind="loading" message={LOADING_ATTENDANCE} />;

  const remove = async (id) => {
    const result = await service.removeMakeup(id);
    if (result.ok) await load();
    return result;
  };
  const register = ({
    plan, name, cycle, attendance,
  }) => setTarget({
    planId: plan.id,
    person: personName,
    course: name,
    month: monthName(cycle.startsOn),
    usage: attendance.usage,
    unrecovered: attendance.unrecovered,
    options: attendance.options,
  });
  const closePanel = () => setTarget(null);

  return (
    <div className="person-attendance">
      {cards.length === 0 && <p className="text-md">{NO_PLANS}</p>}
      {cards.map((card) => (
        <SubscriptionCard
          key={card.id}
          title={card.title}
          entries={card.entries}
          onRemove={remove}
          onRegister={register}
        />
      ))}
      <MakeupPanel target={target} onClose={closePanel} onSaved={() => { closePanel(); load(); }} />
    </div>
  );
}

PersonAttendance.propTypes = {
  personName: PropTypes.string.isRequired,
  subscriptions: PropTypes.arrayOf(PropTypes.shape({
    status: PropTypes.string, plans: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })),
  })).isRequired,
  data: PropTypes.shape({
    holidays: PropTypes.arrayOf(PropTypes.shape({})),
    classCancellations: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  named: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
};
