import PropTypes from 'prop-types';

import RentalBlockCard from './RentalBlockCard';
import SessionCard from './SessionCard';
import SingleClassCard from './SingleClassCard';

import '../css/day-agenda.css';

/**
 * One day's classes and rented spaces, earliest first (by start, then end). A day
 * with none says so: the academy being closed is ordinary information, not a
 * gap to hide. A rented space is never a class, so it gets no action and no link. The academy's
 * single class is drawn apart (`singleClassNames(single)` gives its teacher's and genre's names)
 * and links to its own page.
 *
 * `renderSessionAction(session)`, when given, returns what goes under each class.
 * `teacherLink(teacher)`, when given, says where each teacher's name links to (see
 * SessionCard).
 */
function DayAgenda({
  day, sessions, rentalBlocks = [], singleClasses = [], singleClassNames = () => ({}),
  renderSessionAction = undefined, teacherLink = undefined,
}) {
  const entries = [
    ...sessions.map((session) => ({
      key: session.id, start: session.slot.start, end: session.slot.end, session,
    })),
    ...rentalBlocks.map((block) => ({
      key: block.id, start: block.start, end: block.end, block,
    })),
    ...singleClasses.map((single) => ({
      key: single.id, start: single.start, end: single.end, single, names: singleClassNames(single),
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
          {entries.map(({
            key, session, block, single, names,
          }) => (
            <li key={key}>
              {session ? (
                <SessionCard
                  session={session}
                  action={renderSessionAction?.(session)}
                  teacherLink={teacherLink}
                />
              ) : null}
              {block && <RentalBlockCard block={block} />}
              {single && (
                <SingleClassCard
                  offer={single}
                  teacherName={names.teacherName}
                  genreName={names.genreName}
                />
              )}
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
  singleClasses: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })),
  singleClassNames: PropTypes.func,
  renderSessionAction: PropTypes.func,
  teacherLink: PropTypes.func,
};

export default DayAgenda;
