import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import '../css/session-card.css';

// 'sábado 19 de diciembre' / 'miércoles 16' for an ISO date (odd/tasks/class-postponements S8).
const LONG = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
});
const SHORT = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', timeZone: 'UTC' });
const inWords = (format, date) => format.format(new Date(`${date}T00:00:00Z`)).replace(',', '');

/**
 * One class. Used both in the day agenda and in the week columns, so it
 * carries no layout of its own beyond its internal stacking.
 *
 * The teacher's name links to their profile. That was the point of the whole
 * data model: a session already knows who teaches it, so reading the schedule
 * and finding out who that person is should not be two separate journeys.
 *
 * The time is the first line and is set apart from the lines of detail below it (a
 * step larger, heavier and in the primary colour; the stylesheet does the last two),
 * because it is what a visitor scans the schedule for.
 *
 * A replaced class keeps its titular and adds who gives it instead, linked the same way
 * (odd/tasks/teacher-replacements S4).
 *
 * A postponed class shows its time struck through and where it goes on its original day,
 * and "Postergada del …" on its new day (odd/tasks/class-postponements S8).
 *
 * `action` is whatever a page wants under the class (the attendance controls of a
 * signed-in member). It is rendered as the last child of the card, with no wrapper
 * of its own, so a card without one is the same markup as before.
 *
 * `teacherLink(teacher)`, when given, says where the teacher's name goes instead of
 * the teachers page: it returns the `to` and, optionally, the router `state` of the
 * link. The schedule uses it to open the profile over itself. Without it the link is
 * the one it always was, which is what the Home strip relies on.
 */
function SessionCard({ session, action = undefined, teacherLink = undefined }) {
  const {
    genre, slot, teacher, level, note, replacement, movedTo, postponedFrom,
  } = session;
  const linkOf = (person) => teacherLink?.(person) ?? { to: `/teachers/${person.id}` };
  const link = teacher && linkOf(teacher);
  const replacementLink = replacement && linkOf(replacement);

  return (
    <article className="session-card">
      <p className={`text-md session-card__time${movedTo ? ' session-card__time--moved' : ''}`}>
        <time dateTime={slot.start}>{slot.start}</time>
        {' – '}
        <time dateTime={slot.end}>{slot.end}</time>
      </p>

      <h3 className="heading-xs session-card__genre">{genre.name}</h3>

      {(teacher || level) && (
        <p className="text-sm session-card__detail">
          {teacher && (
            <Link className="session-card__teacher" to={link.to} state={link.state}>
              {teacher.name}
            </Link>
          )}
          {teacher && level ? ' · ' : ''}
          {level}
        </p>
      )}

      {movedTo && (
        <p className="text-sm session-card__moved">
          {`Esta semana pasa al ${inWords(LONG, movedTo.date)}, de ${movedTo.startsAt} a ${movedTo.endsAt}.`}
        </p>
      )}
      {postponedFrom && (
        <p className="text-sm session-card__moved">
          {`Postergada del ${inWords(SHORT, postponedFrom.date)}.`}
        </p>
      )}

      {note && <p className="text-sm session-card__note">{note}</p>}

      {replacement && (
        <p className="text-sm session-card__replacement">
          {'Esta clase la dicta '}
          <Link className="session-card__teacher" to={replacementLink.to} state={replacementLink.state}>
            {replacement.name}
          </Link>
          {' en reemplazo.'}
        </p>
      )}

      {action}
    </article>
  );
}

SessionCard.propTypes = {
  session: PropTypes.shape({
    genre: PropTypes.shape({ name: PropTypes.string.isRequired }).isRequired,
    slot: PropTypes.shape({
      start: PropTypes.string.isRequired,
      end: PropTypes.string.isRequired,
    }).isRequired,
    teacher: PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string,
    }),
    level: PropTypes.string,
    note: PropTypes.string,
    movedTo: PropTypes.shape({
      date: PropTypes.string, startsAt: PropTypes.string, endsAt: PropTypes.string,
    }),
    postponedFrom: PropTypes.shape({ date: PropTypes.string }),
    replacement: PropTypes.shape({
      id: PropTypes.string.isRequired,
      name: PropTypes.string,
    }),
  }).isRequired,
  action: PropTypes.node,
  teacherLink: PropTypes.func,
};

export default SessionCard;
