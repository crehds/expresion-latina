/**
 * The confirmations whose class is no longer in the schedule (Spec: Schedule
 * Changes), said as who to contact (owner, odd/tasks/admin-polish S14).
 *
 * A class that was cancelled or moved leaves the confirmations made for it behind,
 * and the member cannot see them any more. They are grouped by the class they were
 * for, in date and time order: each class is headed by what the members confirmed,
 * from the snapshot stored with the confirmation (the class name, the date, the times
 * and the room), and how many confirmed it, folded into one line that opens to the members
 * by name. Each name links to the person file (a name with no person is plain text): this
 * page shows names only. A button copies the names of a class, one per line, and says
 * whether it could. It renders nothing when no confirmation stopped matching.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { Button } from '../../../components';
import { occurrenceKey } from '../domain/occurrences';
import {
  COPY_FAILED, COPY_NAMES, MISMATCH_INTRO, MISMATCH_TITLE, NAMES_COPIED, UNNAMED_MEMBER,
  attendeeCount, changedSummary, copyNamesLabel, occurrenceLine,
} from './attendanceCopy';

import './css/mismatch-list.css';

const BACK_LABEL = 'Volver a asistencia';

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

function ChangedClass({ info, rows, personIds }) {
  const titleId = useId();
  const whenId = useId();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const { pathname, search } = useLocation();
  const members = rows
    .map((row) => ({ id: row.memberId, name: row.fullName ?? UNNAMED_MEMBER }))
    .sort(byName);
  const [status, copyNames] = useCopyNames(members.map(({ name }) => name));

  return (
    <li className="mismatch-list__class">
      <h4 className="mismatch-list__line">
        <button
          type="button"
          className="mismatch-list__toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((was) => !was)}
        >
          <span className="heading-xs mismatch-list__genre" id={titleId}>{info.genreName}</span>
          <span className="mismatch-list__when" id={whenId}>{occurrenceLine(info)}</span>
          <span className="mismatch-list__gone">{attendeeCount(rows.length)}</span>
          <span className="mismatch-list__chevron" aria-hidden="true">›</span>
        </button>
      </h4>
      <div className="mismatch-list__body" id={bodyId} hidden={!open}>
        {/* Named by the class and its date, as the chosen class above may share the genre. */}
        <ul className="mismatch-list__members" aria-labelledby={`${titleId} ${whenId}`}>
          {members.map(({ id, name }) => (
            <li key={id}>
              {personIds.has(id) ? (
                <Link
                  className="mismatch-list__name"
                  to={`/admin/people/${encodeURIComponent(personIds.get(id))}`}
                  state={{ back: { to: `${pathname}${search}`, label: BACK_LABEL } }}
                >
                  {name}
                </Link>
              ) : (
                <span className="mismatch-list__name mismatch-list__name--plain">{name}</span>
              )}
            </li>
          ))}
        </ul>
        <div className="mismatch-list__copy">
          <Button aria-label={copyNamesLabel(info)} onClick={copyNames}>{COPY_NAMES}</Button>
          <p className="mismatch-list__status" role="status" aria-live="polite">{status}</p>
        </div>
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
  personIds: PropTypes.instanceOf(Map).isRequired,
};

// In the phone sheet the sheet's own title names the list, so it does not repeat it.
const NO_PEOPLE = new Map();

// `personIds` maps an account id to the person file it opens; a name with none is plain text.
export default function MismatchList({ rows, personIds = NO_PEOPLE, inSheet = false }) {
  const titleId = useId();

  if (rows.length === 0) {
    return null;
  }
  const grouped = byClass(rows);
  const summary = <p className="mismatch-list__summary">{changedSummary(grouped.length, rows.length)}</p>;

  return (
    <section
      className={inSheet ? 'mismatch-list mismatch-list--sheet' : 'mismatch-list'}
      aria-labelledby={inSheet ? undefined : titleId}
    >
      {!inSheet && (
        <div className="mismatch-list__head">
          <h3 className="heading-sm mismatch-list__title" id={titleId}>{MISMATCH_TITLE}</h3>
          {summary}
        </div>
      )}
      <p className="text-md mismatch-list__intro">{MISMATCH_INTRO}</p>
      {inSheet && summary}
      <ul className="mismatch-list__classes">
        {grouped.map((item) => (
          <ChangedClass key={item.key} info={item.info} rows={item.rows} personIds={personIds} />
        ))}
      </ul>
    </section>
  );
}

MismatchList.propTypes = {
  rows: PropTypes.arrayOf(rowShape).isRequired,
  personIds: PropTypes.instanceOf(Map),
  inSheet: PropTypes.bool,
};
