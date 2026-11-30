/**
 * The classes of the week ahead and who confirmed each one (Spec: Admin-Only
 * Attendee Visibility), folded so a long week stays short (owner, L4-L6).
 *
 * It takes every class already in date and start order, each with its
 * confirmations, and folds them by day, genre or teacher: each group is closed
 * behind one line (its name, how many classes and how many people), and each class
 * is one line with an occupancy bar and its count. The names show only when a class
 * is opened, sorted; a name is all that is shown of a member, and the member id is
 * only a React key. A class is written from the snapshot its confirmations stored
 * when it has any (the page passes it), so it stays as the members confirmed it.
 *
 * The search cuts across the groups: it keeps the classes whose name, teacher or
 * member names hold the text, with neither case nor accents counting, opens what it
 * keeps, and says so when nothing is left.
 */
import PropTypes from 'prop-types';
import { useId } from 'react';

import { Disclosure } from '../../../components';
import {
  NO_SEARCH_MATCH, NO_TEACHER, UNNAMED_MEMBER, attendeeCount, dayLabel, groupLine, occurrenceLine,
} from './attendanceCopy';

import './css/attendee-list.css';

const byName = (a, b) => a.name.localeCompare(b.name, 'es');

// "maria" finds "María".
const fold = (text) => (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const matches = (item, needle) => [
  item.info.genreName, item.teacherName, ...item.rows.map((row) => row.fullName),
].some((text) => fold(text).includes(needle));

const GROUP_LABEL = {
  day: (item) => dayLabel(item.info.classDate),
  genre: (item) => item.info.genreName,
  teacher: (item) => item.teacherName ?? NO_TEACHER,
};

// Days keep the order of the week; genres and teachers go alphabetically.
function groupClasses(classes, groupBy) {
  const groups = new Map();
  classes.forEach((item) => {
    const label = GROUP_LABEL[groupBy](item);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(item);
  });
  const list = [...groups].map(([label, items]) => ({ label, classes: items }));
  return groupBy === 'day' ? list : list.sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

const peopleIn = (classes) => classes.reduce((sum, item) => sum + item.rows.length, 0);

function ClassLine({ item, most, open }) {
  const nameId = useId();
  const { info, teacherName, rows } = item;
  const line = (
    <span className="attendee-list__line">
      <span className="attendee-list__genre" id={nameId}>{info.genreName}</span>
      <span className="attendee-list__when">{occurrenceLine(info)}</span>
      {teacherName && <span className="attendee-list__teacher">{teacherName}</span>}
      {/* There is no capacity in the data model, so the bar is relative to the
          fullest class of the week; the count beside it is its text equivalent. */}
      <meter className="attendee-list__bar" min={0} max={most} value={rows.length} aria-hidden="true" />
      <span className="attendee-list__count">{attendeeCount(rows.length)}</span>
    </span>
  );

  // A class nobody confirmed has no names to open.
  if (rows.length === 0) {
    return <li className="attendee-list__class">{line}</li>;
  }

  const attendees = rows
    .map((row) => ({ key: row.memberId, name: row.fullName ?? UNNAMED_MEMBER }))
    .sort(byName);

  return (
    <li className="attendee-list__class">
      <Disclosure summary={line} open={open}>
        <ul className="attendee-list__names" aria-labelledby={nameId}>
          {attendees.map(({ key, name }) => (
            <li className="text-md attendee-list__name" key={key}>{name}</li>
          ))}
        </ul>
      </Disclosure>
    </li>
  );
}

const rowShape = PropTypes.shape({
  memberId: PropTypes.string.isRequired,
  fullName: PropTypes.string,
});

const classShape = PropTypes.shape({
  key: PropTypes.string.isRequired,
  // The stored snapshot of the first confirmation, or the scheduled class.
  info: PropTypes.shape({
    classDate: PropTypes.string,
    startTime: PropTypes.string,
    endTime: PropTypes.string,
    genreName: PropTypes.string,
    roomLabel: PropTypes.string,
  }).isRequired,
  teacherName: PropTypes.string,
  rows: PropTypes.arrayOf(rowShape).isRequired,
});

ClassLine.propTypes = {
  item: classShape.isRequired,
  most: PropTypes.number.isRequired,
  open: PropTypes.bool.isRequired,
};

export default function AttendeeList({ classes, groupBy, query = '' }) {
  const needle = fold(query.trim());
  const shown = needle ? classes.filter((item) => matches(item, needle)) : classes;

  if (shown.length === 0) {
    return <p className="text-md attendee-list__empty">{NO_SEARCH_MATCH}</p>;
  }

  // Of the whole week, so a bar keeps its length while the admin searches.
  const most = Math.max(1, ...classes.map((item) => item.rows.length));
  const open = needle !== '';

  return (
    <ul className="attendee-list">
      {groupClasses(shown, groupBy).map((group) => (
        <li className="attendee-list__group" key={group.label}>
          <Disclosure
            summary={groupLine(group.label, group.classes.length, peopleIn(group.classes))}
            open={open}
          >
            <ul className="attendee-list__classes">
              {group.classes.map((item) => (
                <ClassLine key={item.key} item={item} most={most} open={open} />
              ))}
            </ul>
          </Disclosure>
        </li>
      ))}
    </ul>
  );
}

AttendeeList.propTypes = {
  classes: PropTypes.arrayOf(classShape).isRequired,
  groupBy: PropTypes.oneOf(['day', 'genre', 'teacher']).isRequired,
  query: PropTypes.string,
};
