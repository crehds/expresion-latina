/**
 * The confirmations whose class is no longer in the schedule (Spec: Schedule
 * Changes), said as who to contact (owner, odd/tasks/admin-polish S14).
 *
 * A class that was cancelled or moved leaves the confirmations made for it behind,
 * and the member cannot see them any more. They are grouped by the class they were
 * for, in date and time order: each class is headed by what the members confirmed,
 * from the snapshot stored with the confirmation (the class name, the date, the times
 * and the room), and how many confirmed it, then the members by name. Each name links
 * to the member page, which holds the contact data: this page shows names only. A
 * button copies the names of a class, one per line, and says whether it could. It
 * renders nothing when no confirmation stopped matching.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '../../../components';
import { occurrenceKey } from '../domain/occurrences';
import {
  COPY_FAILED, COPY_NAMES, MISMATCH_INTRO, MISMATCH_TITLE, NAMES_COPIED, UNNAMED_MEMBER,
  copyNamesLabel, notInScheduleLine, occurrenceLine,
} from './attendanceCopy';

import './css/mismatch-list.css';

const byName = (a, b) => a.name.localeCompare(b.name, 'es');
const startOf = ({ classDate, startTime }) => `${classDate} ${startTime}`;

// The confirmations by the class they were for, in date and time order.
function byClass(rows) {
  const classes = new Map();
  rows.forEach((row) => {
    const key = occurrenceKey(row);
    if (!classes.has(key)) classes.set(key, { key, info: row, rows: [] });
    classes.get(key).rows.push(row);
  });
  return [...classes.values()].sort((a, b) => startOf(a.info).localeCompare(startOf(b.info)));
}

/** `[status, copy]`: copies the names one per line and says whether it could. */
export function useCopyNames(names) {
  const [status, setStatus] = useState('');
  const copy = async () => {
    try {
      // Throws as well when the browser has no clipboard, or refuses it here.
      await navigator.clipboard.writeText(names.join('\n'));
      setStatus(NAMES_COPIED);
    } catch {
      setStatus(COPY_FAILED);
    }
  };
  return [status, copy];
}

function ChangedClass({ info, rows }) {
  const titleId = useId();
  const whenId = useId();
  const members = rows
    .map((row) => ({ id: row.memberId, name: row.fullName ?? UNNAMED_MEMBER }))
    .sort(byName);
  const [status, copyNames] = useCopyNames(members.map(({ name }) => name));

  return (
    <li className="mismatch-list__class">
      <h4 className="heading-xs mismatch-list__genre" id={titleId}>{info.genreName}</h4>
      <p className="mismatch-list__when" id={whenId}>{occurrenceLine(info)}</p>
      <p className="mismatch-list__gone">{notInScheduleLine(rows.length)}</p>
      {/* Named by the class and its date, as the chosen class above may share the genre. */}
      <ul className="mismatch-list__members" aria-labelledby={`${titleId} ${whenId}`}>
        {members.map(({ id, name }) => (
          <li key={id}>
            <Link className="mismatch-list__name" to={`/admin/members/${encodeURIComponent(id)}`}>{name}</Link>
          </li>
        ))}
      </ul>
      <div className="mismatch-list__copy">
        <Button aria-label={copyNamesLabel(info)} onClick={copyNames}>{COPY_NAMES}</Button>
        <p className="mismatch-list__status" role="status" aria-live="polite">{status}</p>
      </div>
    </li>
  );
}

const rowShape = PropTypes.shape({
  memberId: PropTypes.string.isRequired,
  fullName: PropTypes.string,
  classDate: PropTypes.string.isRequired,
  startTime: PropTypes.string.isRequired,
  endTime: PropTypes.string.isRequired,
  genreId: PropTypes.string.isRequired,
  roomKey: PropTypes.string.isRequired,
  genreName: PropTypes.string.isRequired,
  roomLabel: PropTypes.string.isRequired,
});

ChangedClass.propTypes = {
  // The snapshot of the first confirmation of the class.
  info: rowShape.isRequired,
  rows: PropTypes.arrayOf(rowShape).isRequired,
};

// In the phone sheet the sheet's own title names the list, so it does not repeat it.
export default function MismatchList({ rows, inSheet = false }) {
  const titleId = useId();

  if (rows.length === 0) {
    return null;
  }

  return (
    <section
      className={inSheet ? 'mismatch-list mismatch-list--sheet' : 'mismatch-list'}
      aria-labelledby={inSheet ? undefined : titleId}
    >
      {!inSheet && <h3 className="heading-sm mismatch-list__title" id={titleId}>{MISMATCH_TITLE}</h3>}
      <p className="text-md mismatch-list__intro">{MISMATCH_INTRO}</p>
      <ul className="mismatch-list__classes">
        {byClass(rows).map((item) => (
          <ChangedClass key={item.key} info={item.info} rows={item.rows} />
        ))}
      </ul>
    </section>
  );
}

MismatchList.propTypes = {
  rows: PropTypes.arrayOf(rowShape).isRequired,
  inSheet: PropTypes.bool,
};
