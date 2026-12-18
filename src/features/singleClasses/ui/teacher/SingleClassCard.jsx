/**
 * One single class for its teacher (mockup Profesor-MisClases): when it is, how many signed up and
 * their names. Read-only: names and who did not come, no contact data, nothing to mark.
 */
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { longDay } from '../../../courseAttendance/ui/account/attendanceWords';
import { HIDDEN_NAME_NOTE, PARTICIPANT } from '../../../courseAttendance/ui/teacher/teacherCopy';
import useMySingleClasses from '../../composition/useMySingleClasses';
import {
  ABSENT_CHIP, ROSTER_FAILED, ROSTER_LABEL, ROSTER_NOTE, SHOWN_NAMES, SIGNED_UP, SINGLE_CLASS_LABEL,
  moreLabel, timeRange,
} from '../singleClassCopy';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2)
  .map((word) => word[0].toUpperCase())
  .join('');

export default function SingleClassCard({ singleClass, when }) {
  const service = useMySingleClasses();
  const {
    id, name, day, startsAt, endsAt, signedUp,
  } = singleClass;
  const [roster, setRoster] = useState(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let current = true;
    Promise.resolve()
      .then(() => service.roster(id))
      .then((result) => {
        if (!current) return;
        setFailed(!result.ok);
        setRoster(result.ok ? result.data : null);
      })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [service, id]);

  const shown = roster && !all ? roster.slice(0, SHOWN_NAMES) : roster;
  const rest = roster ? roster.length - SHOWN_NAMES : 0;

  return (
    <section className="my-classes__card" aria-labelledby="my-classes-single">
      <p className="my-classes__chip my-classes__kicker">{SINGLE_CLASS_LABEL}</p>
      <h2 className="heading-sm" id="my-classes-single">{name}</h2>
      <p className="text-md">{`${longDay(day)} · ${timeRange(startsAt, endsAt)}`}</p>
      <p className="my-classes__summary">
        <span className="my-classes__chip">{when}</span>
        <strong>{SIGNED_UP(signedUp)}</strong>
      </p>
      {failed && <p className="text-md my-classes__message" role="alert">{ROSTER_FAILED}</p>}
      {roster && (
        <>
          <ul className="my-classes__roster" aria-label={ROSTER_LABEL}>
            {shown.map((row, index) => (
              // Hidden names repeat "Participante"; the order is stable, so the index keys.
              // eslint-disable-next-line react/no-array-index-key
              <li key={index} className="my-classes__person">
                <span className="my-classes__avatar" aria-hidden="true">{initials(row.name ?? PARTICIPANT)}</span>
                <span className="my-classes__name">{row.name ?? PARTICIPANT}</span>
                {row.absent && <span className="my-classes__chip my-classes__chip--absent">{ABSENT_CHIP}</span>}
              </li>
            ))}
          </ul>
          {!all && rest > 0 && (
            <button type="button" className="auth-button my-classes__button" onClick={() => setAll(true)}>
              {moreLabel(rest)}
            </button>
          )}
          <p className="my-classes__note">{ROSTER_NOTE}</p>
          {roster.some((row) => row.name == null) && <p className="my-classes__note">{HIDDEN_NAME_NOTE}</p>}
        </>
      )}
    </section>
  );
}

SingleClassCard.propTypes = {
  singleClass: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    day: PropTypes.string.isRequired,
    startsAt: PropTypes.string.isRequired,
    endsAt: PropTypes.string.isRequired,
    signedUp: PropTypes.number.isRequired,
  }).isRequired,
  when: PropTypes.string.isRequired,
};
