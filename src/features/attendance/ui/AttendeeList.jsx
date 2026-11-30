/**
 * The classes of one focused day, genre or teacher, one at a time (Spec: Admin-Only
 * Attendee Visibility; odd/tasks/admin-polish S11, S12).
 *
 * A compact list of the classes, one line each (the date when asked, the time, the
 * genre, the teacher and the count), every line a link that chooses its class; beside
 * it (under it on a narrow screen) only the chosen class, headed by its date, time,
 * room, teacher, an occupancy bar and its count, with its names sorted in columns so
 * a class of 20 stays short. A name is all that is shown of a member, and the member
 * id is only a React key. A class is written from the snapshot its confirmations
 * stored when it has any (the page passes it), so it stays as the members confirmed it.
 *
 * The search keeps the classes whose name, teacher or member names hold the text, with
 * neither case nor accents counting, names only the members who match unless the class
 * itself does, chooses the first class left when the chosen one goes, and says so when
 * nothing is left.
 */
import PropTypes from 'prop-types';
import { useId } from 'react';
import { Link } from 'react-router-dom';

import { searchClasses } from './attendanceGroups';
import {
  CLASSES_LABEL, NO_SEARCH_MATCH, UNNAMED_MEMBER, attendeeCount, dayLabel, occurrenceLine,
  timeRange,
} from './attendanceCopy';

import './css/attendee-list.css';

const byName = (a, b) => a.name.localeCompare(b.name, 'es');

function ChosenClass({
  info, teacherName = null, count, shown, most,
}) {
  const titleId = useId();
  const attendees = shown
    .map((row) => ({ key: row.memberId, name: row.fullName ?? UNNAMED_MEMBER }))
    .sort(byName);

  return (
    <section className="attendee-list__detail" aria-labelledby={titleId}>
      <header className="attendee-list__header">
        <h4 className="heading-xs attendee-list__genre" id={titleId}>{info.genreName}</h4>
        <p className="attendee-list__when">{occurrenceLine(info)}</p>
        {teacherName && <p className="attendee-list__teacher">{teacherName}</p>}
        <p className="attendee-list__occupancy">
          {/* There is no capacity in the data model, so the bar is relative to the
              fullest class of the week; the count beside it is its text equivalent. */}
          <meter className="attendee-list__bar" min={0} max={most} value={count} aria-hidden="true" />
          <span className="attendee-list__count">{attendeeCount(count)}</span>
        </p>
      </header>
      {attendees.length > 0 && (
        <ul className="attendee-list__names" aria-labelledby={titleId}>
          {attendees.map(({ key, name }) => (
            <li className="text-md attendee-list__name" key={key}>{name}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

const rowShape = PropTypes.shape({
  memberId: PropTypes.string.isRequired,
  fullName: PropTypes.string,
});

// The stored snapshot of the first confirmation, or the scheduled class.
const infoShape = PropTypes.shape({
  classDate: PropTypes.string,
  startTime: PropTypes.string,
  endTime: PropTypes.string,
  genreName: PropTypes.string,
  roomLabel: PropTypes.string,
});

ChosenClass.propTypes = {
  info: infoShape.isRequired,
  teacherName: PropTypes.string,
  // How many confirmed, whatever the search.
  count: PropTypes.number.isRequired,
  // The confirmations to name: the ones the search kept.
  shown: PropTypes.arrayOf(rowShape).isRequired,
  most: PropTypes.number.isRequired,
};

export default function AttendeeList({
  classes, most, classTo, selected = null, withDate = false, query = '',
}) {
  const shown = searchClasses(classes, query);

  if (shown.length === 0) {
    return <p className="text-md attendee-list__empty">{NO_SEARCH_MATCH}</p>;
  }

  const chosen = shown.find((item) => item.key === selected) ?? shown[0];

  return (
    <div className="attendee-list">
      <ul className="attendee-list__classes" aria-label={CLASSES_LABEL}>
        {shown.map((item) => (
          <li key={item.key}>
            <Link
              className="attendee-list__pick"
              to={classTo(item.key)}
              aria-current={item === chosen ? 'true' : undefined}
            >
              {/* The spaces stay outside the spans, so the link's name keeps them. */}
              {withDate && (
                <>
                  <span className="attendee-list__pick-date">{dayLabel(item.info.classDate)}</span>
                  {' '}
                </>
              )}
              <span className="attendee-list__pick-time">{timeRange(item.info)}</span>
              {' '}
              <span className="attendee-list__pick-genre">{item.info.genreName}</span>
              {' '}
              {item.teacherName && (
                <>
                  <span className="attendee-list__pick-teacher">{item.teacherName}</span>
                  {' '}
                </>
              )}
              <span className="attendee-list__pick-count">{attendeeCount(item.rows.length)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <ChosenClass
        info={chosen.info}
        teacherName={chosen.teacherName}
        count={chosen.rows.length}
        shown={chosen.shown}
        most={most}
      />
    </div>
  );
}

AttendeeList.propTypes = {
  // In time order.
  classes: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    info: infoShape.isRequired,
    teacherName: PropTypes.string,
    rows: PropTypes.arrayOf(rowShape).isRequired,
  })).isRequired,
  // The most people in one class of the week, so a bar keeps its length across views.
  most: PropTypes.number.isRequired,
  // The key of the class to show; the first one is shown when it is not in the list.
  selected: PropTypes.string,
  // The address that chooses a class, from its key.
  classTo: PropTypes.func.isRequired,
  // Whether each line carries its date (the classes of a genre or a teacher).
  withDate: PropTypes.bool,
  query: PropTypes.string,
};
