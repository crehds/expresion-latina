/**
 * One class's list for its teacher (S6): names, who missed it and who recovers another class in it.
 * Read-only; the roster gives a teacher no contact data and no ids, and none is shown.
 */
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import useCourseAttendance from '../../composition/useCourseAttendance';
import { longDay, weekdayAndNumber } from '../account/attendanceWords';
import {
  ABSENT, ATTENDED, ENROLLED, HIDDEN_NAME_NOTE, MAKEUP_HERE, MAKEUP_NOTE, PARTICIPANT,
  POSTPONEMENT_MISS, ROSTER_FAILED, ROSTER_LABEL, afterSummary, beforeSummary, momentLine,
  postponedFrom,
} from './teacherCopy';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2)
  .map((word) => word[0].toUpperCase())
  .join('');

export default function ClassRoster({
  summary, title, today, ended,
}) {
  const service = useCourseAttendance();
  const {
    courseId, date, startsAt,
  } = summary;
  // A moved class is read by its original key but happens at its new date and time.
  const shown = {
    date: summary.newDate ?? date,
    startsAt: summary.newStartsAt ?? startsAt,
    endsAt: summary.newEndsAt ?? summary.endsAt,
  };
  const [roster, setRoster] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    Promise.resolve()
      .then(() => service.roster({ courseId, date, startsAt }))
      .then((result) => {
        if (!current) return;
        setFailed(!result.ok);
        setRoster(result.ok ? result.data : null);
      })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [service, courseId, date, startsAt]);

  // The text and the chip's modifier: attended is violet, absent amber, enrolled plain.
  const stateOf = (row) => {
    if (row.absent) return [ABSENT, ' my-classes__chip--absent'];
    if (row.postponementMiss) return [POSTPONEMENT_MISS, ' my-classes__chip--absent'];
    return ended ? [ATTENDED, ' my-classes__chip--attended'] : [ENROLLED, ''];
  };
  const summaryLine = () => {
    if (!roster) return '';
    if (ended) {
      const absent = roster.filter((r) => r.absent).length;
      const missed = roster.filter((r) => r.postponementMiss).length;
      return afterSummary({ attended: roster.length - absent - missed, absent, missed });
    }
    const makeups = roster.filter((r) => r.kind === 'makeup').length;
    return beforeSummary({ enrolled: roster.length - makeups, makeups });
  };

  return (
    <section className="my-classes__card" aria-labelledby="my-classes-class">
      <h2 className="heading-sm" id="my-classes-class">{title}</h2>
      <p className="text-md">{`${longDay(shown.date)} · ${shown.startsAt} a ${shown.endsAt}`}</p>
      {summary.newDate && <p className="my-classes__note">{`${postponedFrom(weekdayAndNumber(date))}.`}</p>}
      {failed && <p className="text-md my-classes__message" role="alert">{ROSTER_FAILED}</p>}
      {roster && (
        <>
          <p className="my-classes__summary">
            <span className="my-classes__chip">
              {momentLine({
                ended, today: shown.date === today, startsAt: shown.startsAt, date: shown.date,
              })}
            </span>
            <strong>{summaryLine()}</strong>
          </p>
          <ul className="my-classes__roster" aria-label={ROSTER_LABEL}>
            {roster.map((row, index) => {
              const [state, modifier] = stateOf(row);
              const name = row.name ?? PARTICIPANT;
              return (
                // Hidden names repeat "Participante"; the order is stable, so the index keys.
                // eslint-disable-next-line react/no-array-index-key
                <li key={`${row.kind} ${index}`} className="my-classes__person">
                  <span className="my-classes__avatar" aria-hidden="true">{initials(name)}</span>
                  <span className="my-classes__name">{name}</span>
                  {row.kind === 'makeup' && <span className="my-classes__chip my-classes__chip--makeup">{MAKEUP_HERE}</span>}
                  <span className={`my-classes__chip${modifier}`}>{state}</span>
                </li>
              );
            })}
          </ul>
          <p className="my-classes__note">{MAKEUP_NOTE}</p>
          {roster.some((row) => row.name == null) && <p className="my-classes__note">{HIDDEN_NAME_NOTE}</p>}
        </>
      )}
    </section>
  );
}

ClassRoster.propTypes = {
  summary: PropTypes.shape({
    courseId: PropTypes.string.isRequired,
    date: PropTypes.string.isRequired,
    startsAt: PropTypes.string.isRequired,
    endsAt: PropTypes.string.isRequired,
    newDate: PropTypes.string,
    newStartsAt: PropTypes.string,
    newEndsAt: PropTypes.string,
  }).isRequired,
  title: PropTypes.string.isRequired,
  today: PropTypes.string.isRequired,
  ended: PropTypes.bool.isRequired,
};
