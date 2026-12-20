/**
 * The member's classes of one confirmed plan in Mi cuenta (S7; mockup Publico-Cuenta, prop `plan`):
 * each with its state, where an absence was recovered, and for a partial plan how many of its
 * make-ups were used. Read-only. The computation is `planAttendance`, shared with the admin.
 * A postponed class (odd/tasks/class-postponements S3, S7, S8) reads "Postergada al sábado 19 de
 * diciembre, 13:00" on its original row, and the moved class has its own row.
 */
import PropTypes from 'prop-types';
import planAttendance from '../../domain/planAttendance';
import { CLASS_STATE_LABEL, classDay, makeupUsageLine } from '../courseAttendanceCopy';
import { dayAndMonth, shortDay, slotsText } from './attendanceWords';

const ONLY_ACADEMY = 'Solo la academia registra la asistencia.';

const hhmm = (time) => time.slice(0, 5);

/** The plan's cycle as `planAttendance` reads it, from the catalog rows; null without an end. */
function cycleOf(plan, catalog) {
  const row = catalog.courseCycles.find((c) => c.id === plan.cycleId);
  if (!row?.ends_on) return null;
  return {
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    slots: catalog.cycleSlots
      .filter((s) => s.cycle_id === row.id)
      .map((s) => ({ weekday: s.weekday, startsAt: hhmm(s.starts_at), endsAt: hhmm(s.ends_at) })),
  };
}

/** The words of a row's chip. */
function stateText(c) {
  if (c.state === 'postponed') return `${CLASS_STATE_LABEL.postponed} al ${classDay(c.movedTo.date)}, ${c.movedTo.startsAt}`;
  if (c.recoveredOn) return `${CLASS_STATE_LABEL.absent} · recuperada el ${dayAndMonth(c.recoveredOn.date)}`;
  return CLASS_STATE_LABEL[c.state];
}

export default function PlanAttendance({
  plan, title, catalog, absences, makeups, now, agreements = [], misses = [],
}) {
  const course = catalog.courses.find((c) => c.id === plan.courseId);
  const cycle = cycleOf(plan, catalog);
  const result = planAttendance({
    plan,
    cycle,
    courseEndsOn: course?.ends_on ?? null,
    holidays: catalog.holidays,
    cancelled: catalog.classCancellations
      .filter((c) => c.course_id === plan.courseId)
      .map((c) => ({ id: c.id, date: c.date, startsAt: hhmm(c.starts_at) })),
    agreements,
    postponements: (catalog.classPostponements ?? [])
      .filter((p) => p.course_id === plan.courseId)
      .map((p) => ({
        id: p.id,
        date: p.date,
        startsAt: hhmm(p.starts_at),
        newDate: p.new_date,
        newStartsAt: hhmm(p.new_starts_at),
        newEndsAt: hhmm(p.new_ends_at),
      })),
    misses: misses.filter((m) => m.planId === plan.id),
    absences: absences.filter((a) => a.planId === plan.id),
    makeups: makeups.filter((m) => m.planId === plan.id),
    now,
  });
  if (!result || result.classes.length === 0) {
    return null;
  }
  const headingId = `attendance-${plan.id}`;
  const slots = slotsText(cycle.slots);
  const heading = ['Mis clases', title, slots].filter(Boolean).join(' · ');

  return (
    <div className="account__attendance" role="group" aria-labelledby={headingId}>
      <p className="account__hint account__attendance-title" id={headingId}>{heading}</p>
      <ul className="account__attendance-list">
        {result.classes.map((c) => (
          <li key={`${c.date} ${c.startsAt}`} className="account__attendance-row">
            <span>{c.postponedFrom ? `${shortDay(c.date)}, ${c.startsAt}` : shortDay(c.date)}</span>
            <span className="account__attendance-state">
              <span className={`account__chip account__chip--${c.recoveredOn ? 'attended' : c.state}`}>
                {stateText(c)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {result.usage.applies
        ? <p className="account__text account__attendance-usage">{makeupUsageLine(result.usage)}</p>
        : <p className="account__hint">{ONLY_ACADEMY}</p>}
    </div>
  );
}

PlanAttendance.propTypes = {
  plan: PropTypes.shape({
    id: PropTypes.string.isRequired,
    courseId: PropTypes.string,
    cycleId: PropTypes.string,
  }).isRequired,
  title: PropTypes.string.isRequired,
  catalog: PropTypes.shape({
    courses: PropTypes.arrayOf(PropTypes.shape({})),
    courseCycles: PropTypes.arrayOf(PropTypes.shape({})),
    cycleSlots: PropTypes.arrayOf(PropTypes.shape({})),
    holidays: PropTypes.arrayOf(PropTypes.shape({})),
    classCancellations: PropTypes.arrayOf(PropTypes.shape({})),
    classPostponements: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  absences: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  makeups: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  // The plan's agreements (`forPlans`): a cancelled class with none shifts the plan (S6 D1).
  agreements: PropTypes.arrayOf(PropTypes.shape({})),
  // The member's "Por la postergación" marks (`forPlans`): `{ planId, postponementId }`.
  misses: PropTypes.arrayOf(PropTypes.shape({})),
  now: PropTypes.instanceOf(Date).isRequired,
};
