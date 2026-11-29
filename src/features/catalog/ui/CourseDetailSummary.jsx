/**
 * The side summary of the course detail page (S4, S5, S7): the current cycle,
 * its class count and holidays, and the next class. Everything comes from the
 * stored cycles and slots through `cycleFacts`, never from the form being typed.
 */
import PropTypes from 'prop-types';
import { useId } from 'react';

import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { limaInstant, todayInLima } from '../../../shared/limaCalendar';
import { cycleFacts } from './CourseCycles';
import {
  CURRENT_CYCLE, HOLIDAYS_IN_CYCLE, NEXT_CLASS, NO_CURRENT_CYCLE, NO_NEXT_CLASS, SUMMARY_TITLE,
  classCount,
} from './coursesAdminCopy';

import './css/course-detail.css';

const holidayText = (h) => `${formatDateOnlyOrNull(h.day)} (${h.name})`;

/** The first class after `now` in any cycle, or `undefined`. */
function nextClassOf(facts, now) {
  return facts
    .flatMap(({ sessions }) => sessions)
    .filter((s) => limaInstant(s.date, s.startsAt) > now)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt))[0];
}

export default function CourseDetailSummary({
  course, slots, cycles, holidays, now,
}) {
  const titleId = useId();
  const today = todayInLima(now);
  const facts = cycles.map((cycle) => ({
    cycle,
    ...cycleFacts({
      cycle, course, slots, holidays,
    }),
  }));
  const current = facts.find(({ cycle }) => cycle.startsOn <= today && today <= cycle.endsOn);
  const next = nextClassOf(facts, now);

  return (
    <section className="course-detail__summary" aria-labelledby={titleId}>
      <h3 className="heading-xs" id={titleId}>{SUMMARY_TITLE}</h3>
      {current ? (
        <>
          <p>
            <strong>{CURRENT_CYCLE}</strong>
            <br />
            {`Del ${formatDateOnlyOrNull(current.cycle.startsOn)} al ${formatDateOnlyOrNull(current.cycle.endsOn)}`}
          </p>
          <p>{classCount(current.sessions.length)}</p>
          {current.inside.length > 0 && (
            <p>{`${HOLIDAYS_IN_CYCLE} ${current.inside.map(holidayText).join(', ')}`}</p>
          )}
        </>
      ) : <p>{NO_CURRENT_CYCLE}</p>}
      <p>
        <strong>{NEXT_CLASS}</strong>
        <br />
        {next ? `${formatDateOnlyOrNull(next.date)}, ${next.startsAt}` : NO_NEXT_CLASS}
      </p>
    </section>
  );
}

CourseDetailSummary.propTypes = {
  course: PropTypes.shape({ endsOn: PropTypes.string }).isRequired,
  slots: PropTypes.arrayOf(PropTypes.shape({ startsAt: PropTypes.string })).isRequired,
  cycles: PropTypes.arrayOf(PropTypes.shape({ startsOn: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  now: PropTypes.instanceOf(Date).isRequired,
};
