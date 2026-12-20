/**
 * The side summary of the course detail page (S4, S5, S7;
 * odd/tasks/course-cycles S4): the cycle covering today, the classes and
 * holidays of its month row covering today, and the next class. Everything
 * comes from the stored cycles, never from a form being typed.
 */
import PropTypes from 'prop-types';

import { Card } from '../../../components';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { addDays, limaInstant, todayInLima } from '../../../shared/limaCalendar';
import { cycleSessions, holidaysInCycle } from '../domain/cycles';
import { cycleOn } from '../domain/monthRows';
import { rowsOf } from './CourseCycles';
import {
  CURRENT_CYCLE, HOLIDAYS_IN_MONTH, NEXT_CLASS, NO_CURRENT_CYCLE, NO_NEXT_CLASS, SUMMARY_TITLE,
  classCount, cycleDates, holidaysText, monthLabel,
} from './coursesAdminCopy';

import './css/course-detail.css';

/**
 * The first class after `now` in any cycle that is not cancelled, or `undefined`. A postponed
 * class counts where it now happens (odd/tasks/class-postponements D2).
 */
function nextClassOf(cycles, holidays, now, today, cancelled, postponed) {
  return cycles
    .flatMap((cycle) => {
      const from = cycle.startsOn > today ? cycle.startsOn : today;
      // An open cycle is read a month ahead: far enough to reach its next class.
      const to = cycle.endsOn ?? addDays(from, 31);
      return cycleSessions({ cycle: { startsOn: from, endsOn: to }, slots: cycle.slots, holidays });
    })
    .filter((s) => !cancelled.some((c) => c.date === s.date && c.startsAt === s.startsAt))
    .map((s) => {
      const moved = postponed.find((p) => p.date === s.date && p.startsAt === s.startsAt);
      return moved ? { date: moved.newDate, startsAt: moved.newStartsAt } : s;
    })
    .filter((s) => limaInstant(s.date, s.startsAt) > now)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt))[0];
}

export default function CourseDetailSummary({
  cycles, holidays, now, cancellations = [], postponements = [],
}) {
  const today = todayInLima(now);
  const current = cycleOn(cycles, today);
  const month = current && rowsOf(current, holidays, today)
    .find((row) => row.from <= today && today <= row.to);
  const inside = month ? holidaysInCycle({ startsOn: month.from, endsOn: month.to }, holidays) : [];
  const next = nextClassOf(cycles, holidays, now, today, cancellations, postponements);

  return (
    <Card title={SUMMARY_TITLE}>
      {current ? (
        <>
          <p>
            <strong>{CURRENT_CYCLE}</strong>
            <br />
            {cycleDates(current)}
          </p>
          <p>{`${monthLabel(month.month)}: ${classCount(month.classCount)}`}</p>
          {inside.length > 0 && <p>{`${HOLIDAYS_IN_MONTH} ${holidaysText(inside)}`}</p>}
        </>
      ) : <p>{NO_CURRENT_CYCLE}</p>}
      <p>
        <strong>{NEXT_CLASS}</strong>
        <br />
        {next ? `${formatDateOnlyOrNull(next.date)}, ${next.startsAt}` : NO_NEXT_CLASS}
      </p>
    </Card>
  );
}

CourseDetailSummary.propTypes = {
  /** The course's cycles, oldest first, each with its `slots`. */
  cycles: PropTypes.arrayOf(PropTypes.shape({ startsOn: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  now: PropTypes.instanceOf(Date).isRequired,
  /** The course's cancelled class dates, `{ date, startsAt }`. */
  cancellations: PropTypes.arrayOf(PropTypes.shape({ date: PropTypes.string })),
  postponements: PropTypes.arrayOf(
    PropTypes.shape({ date: PropTypes.string, newDate: PropTypes.string }),
  ),
};
