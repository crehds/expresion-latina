import PropTypes from 'prop-types';

import RentalBlockCard from './RentalBlockCard';
import SessionCard from './SessionCard';

import '../css/day-agenda.css';

/**
 * One day's classes and rented spaces, earliest first (by start, then end). A day
 * with neither says so: the academy being closed is ordinary information, not a
 * gap to hide. A rented space is never a class, so it gets no action and no link.
 *
 * `renderSessionAction(session)`, when given, returns what goes under each class.
 * `teacherLink(teacher)`, when given, says where each teacher's name links to (see
 * SessionCard).
 */
function DayAgenda({
  day, sessions, rentalBlocks = [], renderSessionAction = undefined, teacherLink = undefined,
}) {
  const entries = [
    ...sessions.map((session) => ({
      key: session.id, start: session.slot.start, end: session.slot.end, session,
    })),
    ...rentalBlocks.map((block) => ({
      key: block.id, start: block.start, end: block.end, block,
    })),
  ].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));

  return (
    <section className="day-agenda" aria-label={day.name}>
      {entries.length === 0 ? (
        <p className="text-sm day-agenda__empty">
          No hay clases los
          {' '}
          {day.name.toLowerCase()}
          .
        </p>
      ) : (
        <ol className="day-agenda__list">
          {entries.map(({ key, session, block }) => (
            <li key={key}>
              {session ? (
                <SessionCard
                  session={session}
                  action={renderSessionAction?.(session)}
                  teacherLink={teacherLink}
                />
              ) : <RentalBlockCard block={block} />}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

DayAgenda.propTypes = {
  day: PropTypes.shape({ name: PropTypes.string.isRequired }).isRequired,
  sessions: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  rentalBlocks: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })),
  renderSessionAction: PropTypes.func,
  teacherLink: PropTypes.func,
};

export default DayAgenda;
