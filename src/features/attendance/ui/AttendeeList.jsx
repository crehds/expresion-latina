/**
 * The classes of one focused day, genre or teacher and who confirmed each one (Spec:
 * Admin-Only Attendee Visibility; odd/tasks/admin-polish S11), with nothing folded.
 *
 * Each class is one line (its name, when and where, its teacher, an occupancy bar and
 * its count) with the names under it, sorted; a name is all that is shown of a member,
 * and the member id is only a React key. A class is written from the snapshot its
 * confirmations stored when it has any (the page passes it), so it stays as the members
 * confirmed it.
 *
 * The search keeps the classes whose name, teacher or member names hold the text, with
 * neither case nor accents counting, names only the members who match unless the class
 * itself does, and says so when nothing is left.
 */
import PropTypes from 'prop-types';
import { useId } from 'react';

import { searchClasses } from './attendanceGroups';
import {
  NO_SEARCH_MATCH, UNNAMED_MEMBER, attendeeCount, occurrenceLine,
} from './attendanceCopy';

import './css/attendee-list.css';

const byName = (a, b) => a.name.localeCompare(b.name, 'es');

function ClassItem({
  info, teacherName = null, count, shown, most,
}) {
  const nameId = useId();
  const attendees = shown
    .map((row) => ({ key: row.memberId, name: row.fullName ?? UNNAMED_MEMBER }))
    .sort(byName);

  return (
    <li className="attendee-list__class">
      <span className="attendee-list__line">
        <span className="attendee-list__genre" id={nameId}>{info.genreName}</span>
        <span className="attendee-list__when">{occurrenceLine(info)}</span>
        {teacherName && <span className="attendee-list__teacher">{teacherName}</span>}
        {/* There is no capacity in the data model, so the bar is relative to the
            fullest class of the week; the count beside it is its text equivalent. */}
        <meter className="attendee-list__bar" min={0} max={most} value={count} aria-hidden="true" />
        <span className="attendee-list__count">{attendeeCount(count)}</span>
      </span>
      {attendees.length > 0 && (
        <ul className="attendee-list__names" aria-labelledby={nameId}>
          {attendees.map(({ key, name }) => (
            <li className="text-md attendee-list__name" key={key}>{name}</li>
          ))}
        </ul>
      )}
    </li>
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

ClassItem.propTypes = {
  info: infoShape.isRequired,
  teacherName: PropTypes.string,
  // How many confirmed, whatever the search.
  count: PropTypes.number.isRequired,
  // The confirmations to name: the ones the search kept.
  shown: PropTypes.arrayOf(rowShape).isRequired,
  most: PropTypes.number.isRequired,
};

export default function AttendeeList({ classes, most, query = '' }) {
  const shown = searchClasses(classes, query);

  if (shown.length === 0) {
    return <p className="text-md attendee-list__empty">{NO_SEARCH_MATCH}</p>;
  }

  return (
    <ul className="attendee-list">
      {shown.map((item) => (
        <ClassItem
          key={item.key}
          info={item.info}
          teacherName={item.teacherName}
          count={item.rows.length}
          shown={item.shown}
          most={most}
        />
      ))}
    </ul>
  );
}

AttendeeList.propTypes = {
  classes: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    info: infoShape.isRequired,
    teacherName: PropTypes.string,
    rows: PropTypes.arrayOf(rowShape).isRequired,
  })).isRequired,
  // The most people in one class of the week, so a bar keeps its length across views.
  most: PropTypes.number.isRequired,
  query: PropTypes.string,
};
