/**
 * Who confirmed each upcoming class (Spec: Admin-Only Attendee Visibility) and
 * which confirmations no longer match the schedule (Spec: Schedule Changes), a
 * section of the admin frame: the frame brings the heading of the area and the
 * landmark, so this one adds only its own level 2 heading.
 *
 * It reads the confirmations of the week ahead, from today in Lima to seven days
 * on, as soon as it opens, and again on "Reintentar". A failed read shows one fixed
 * alert and nothing the backend said. The answer is then compared with the classes
 * the current schedule produces for the same days: every class of the week is listed,
 * with the confirmations that match it, and those that match none go, by the class
 * they were for, under who to contact (S14). Above the list go three counters of the
 * whole week. The list is either an overview, one tile per day, genre or teacher
 * ("Agrupar por", remembered by the browser when it lets us), or the focused view of
 * one of them: its classes listed one line each, beside the names of the one chosen
 * (odd/tasks/admin-polish S11, S12).
 * The address holds the view and the chosen class, so the back button and a shared
 * link work. It opens on today, on the class in progress or the next one. A search
 * filters both views.
 *
 * The comparison fails for the whole list on one malformed confirmation, on
 * purpose. Then the page says it could not compare, and still lists who confirmed
 * what, grouped by the stored occurrence, without a mismatch section: the
 * administrator keeps the attendee list even when the check cannot run. Without
 * an attendance adapter (the backend is off) it renders nothing.
 */
import PropTypes from 'prop-types';
import { useSearchParams } from 'react-router-dom';
import {
  useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
} from 'react';

import {
  FocusBar, OverviewTiles, SearchField, SegmentedControl, useGroupedView,
} from '../../components';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import { occurrenceKey } from '../../features/attendance/domain/occurrences';
import { flagScheduleMismatch, scheduledOccurrences } from '../../features/attendance/domain/scheduleMatch';
import AttendeeList from '../../features/attendance/ui/AttendeeList';
import {
  groupClasses, openingClass, peopleIn, searchClasses,
} from '../../features/attendance/ui/attendanceGroups';
import {
  ADMIN_ATTENDANCE_TITLE,
  ADMIN_READ_ERROR,
  BACK_TO_WEEK,
  CONFIRMED_THIS_WEEK,
  DAY_STEPS,
  EMPTY_CLASSES,
  FULLEST_CLASS,
  GROUP_BY_LEGEND,
  GROUP_BY_OPTIONS,
  GROUP_NAMES,
  LOADING_ATTENDEES,
  NO_ATTENDEES,
  NO_FULLEST_CLASS,
  NO_SEARCH_MATCH,
  RETRY,
  SCHEDULE_COMPARE_ERROR,
  SEARCH_LABEL,
  fullestClassLine,
  groupNumbers,
  matchCount,
} from '../../features/attendance/ui/attendanceCopy';
import MismatchList from '../../features/attendance/ui/MismatchList';
import BackendContext from '../../shared/backend/BackendContext';
import { addDays, isIsoDate, todayInLima } from '../../shared/limaCalendar';

import './css/admin-attendance.css';

// How far ahead the list looks: the days a member can confirm a class for.
const WINDOW_DAYS = 7;

const LOADING = { phase: 'loading' };

const GROUPING_KEY = 'admin-attendance-group-by';
const GROUPINGS = GROUP_BY_OPTIONS.map((option) => option.value);

const byStart = (a, b) => `${a.info.classDate} ${a.info.startTime}`
  .localeCompare(`${b.info.classDate} ${b.info.startTime}`);

// The classes that have confirmations, each written from the snapshot of its first
// one. `occurrenceKey` never validates, so this works for a list the comparison
// refused; with no schedule to ask, the teacher is unknown. A class is chosen in the
// address by its key, so one whose stored date is no calendar day gets a neutral key.
function groupByOccurrence(rows) {
  const groups = new Map();
  rows.forEach((row) => {
    const key = occurrenceKey(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return [...groups]
    .map(([key, groupRows], index) => ({
      key: isIsoDate(groupRows[0].classDate) ? key : `sin-fecha-${index + 1}`,
      info: groupRows[0],
      teacherName: null,
      rows: groupRows,
    }))
    .sort(byStart);
}

// What the page shows for a list it read: every class of the week with its
// confirmations and the confirmations that stopped matching, or the best effort when
// it cannot tell. A class keeps the snapshot its confirmations stored; one nobody
// confirmed is written from the schedule, which also names every teacher.
function compareWithSchedule(rows, { fromDate, toDate }, getSessionsForDate) {
  try {
    const scheduled = scheduledOccurrences(getSessionsForDate, fromDate, toDate);
    const { byOccurrence, mismatched } = flagScheduleMismatch(rows, new Set(scheduled.keys()));
    const classes = [...scheduled].map(([key, occurrence]) => {
      const confirmed = byOccurrence.get(key) ?? [];
      return {
        key,
        info: confirmed[0] ?? occurrence,
        teacherName: occurrence.teacher?.name ?? null,
        rows: confirmed,
      };
    }).sort(byStart);
    return { degraded: false, classes, mismatched };
  } catch {
    return { degraded: true, classes: groupByOccurrence(rows), mismatched: [] };
  }
}

// The three counters of the whole week, whatever the search. Without the comparison
// the page cannot tell which classes nobody confirmed, so that one is left out rather
// than wrong.
function WeekCounters({ classes, degraded }) {
  const confirmed = classes.reduce((sum, item) => sum + item.rows.length, 0);
  const fullest = classes.reduce(
    (best, item) => (item.rows.length > (best?.rows.length ?? 0) ? item : best),
    null,
  );
  return (
    <dl className="admin-attendance__counters">
      <div className="admin-attendance__counter">
        <dt>{CONFIRMED_THIS_WEEK}</dt>
        <dd>{confirmed}</dd>
      </div>
      <div className="admin-attendance__counter">
        <dt>{FULLEST_CLASS}</dt>
        <dd>{fullest ? fullestClassLine(fullest.info, fullest.rows.length) : NO_FULLEST_CLASS}</dd>
      </div>
      {!degraded && (
        <div className="admin-attendance__counter">
          <dt>{EMPTY_CLASSES}</dt>
          <dd>{classes.filter((item) => item.rows.length === 0).length}</dd>
        </div>
      )}
    </dl>
  );
}

WeekCounters.propTypes = {
  classes: PropTypes.arrayOf(PropTypes.shape({
    info: PropTypes.shape({}).isRequired,
    rows: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  })).isRequired,
  degraded: PropTypes.bool.isRequired,
};

// With no view in the address the page lands on its first day, whatever grouping is
// remembered (owner, L9: "Asistencia en hoy"): today, or the next day with classes.
function focusedGroup(groups, { view, value }) {
  if (view === 'focus') return groups.find((group) => group.key === value) ?? null;
  return view === null ? groups[0] : null;
}

// The overview of the week (a tile per day, genre or teacher) or the focused view of
// one of them, as the address says, with the search shared by both.
function ClassesView({ classes, query, onQuery }) {
  const {
    view, by, value, overviewTo, focusTo, chooseGrouping,
  } = useGroupedView({
    storageKey: GROUPING_KEY, groupings: GROUPINGS, fallback: 'day', landing: 'day',
  });
  const [params] = useSearchParams();
  const groups = groupClasses(classes, by);
  const focused = focusedGroup(groups, { view, value });
  // The class the address names, else the one the focused group opens on (S12).
  const selected = focused && (
    focused.classes.find((item) => item.key === params.get('class'))
    ?? openingClass(focused.classes, by, new Date())
  );
  const classTo = (key) => `${focusTo(focused.key)}&${new URLSearchParams({ class: key })}`;
  // Of the whole week, so a bar keeps its length from one view to another.
  const most = Math.max(1, ...classes.map((item) => item.rows.length));
  const matching = searchClasses(classes, query);
  const searching = query.trim() !== '';

  return (
    <>
      {focused && (
        <FocusBar
          label={GROUP_NAMES[by]}
          back={{ label: BACK_TO_WEEK, to: overviewTo }}
          items={groups.map(({ key, label }) => ({ key, label, to: focusTo(key) }))}
          current={focused.key}
          steps={by === 'day' ? DAY_STEPS : undefined}
        />
      )}
      <div className="admin-attendance__controls">
        {!focused && (
          <SegmentedControl
            legend={GROUP_BY_LEGEND}
            options={GROUP_BY_OPTIONS}
            value={by}
            onChange={chooseGrouping}
          />
        )}
        <SearchField label={SEARCH_LABEL} value={query} onChange={onQuery} />
      </div>
      {focused && (
        <>
          <h3 className="heading-xs admin-attendance__focus-title">{focused.label}</h3>
          <AttendeeList
            classes={focused.classes}
            most={most}
            query={query}
            selected={selected.key}
            classTo={classTo}
            withDate={by !== 'day'}
          />
        </>
      )}
      {!focused && searching && (
        <p className="text-md admin-attendance__status" role="status">
          {matching.length > 0 ? matchCount(matching.length) : NO_SEARCH_MATCH}
        </p>
      )}
      {!focused && matching.length > 0 && (
        <OverviewTiles
          label={GROUP_NAMES[by]}
          tiles={groupClasses(matching, by).map((group) => ({
            key: group.key,
            title: group.label,
            detail: groupNumbers(group.classes.length, peopleIn(group.classes)),
            to: focusTo(group.key),
          }))}
        />
      )}
    </>
  );
}

ClassesView.propTypes = {
  classes: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    rows: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  })).isRequired,
  query: PropTypes.string.isRequired,
  onQuery: PropTypes.func.isRequired,
};

export default function AdminAttendance() {
  const { services } = useContext(BackendContext);
  const attendance = services?.attendance ?? null;
  const { getSessionsForDate } = useContent();
  const titleId = useId();
  const [state, setState] = useState(LOADING);
  const [query, setQuery] = useState('');
  // Counts the reads, so that only the latest one may write its answer, and an
  // unmounted page writes none.
  const latestRef = useRef(0);

  const load = useCallback(async () => {
    latestRef.current += 1;
    const mine = latestRef.current;
    setState(LOADING);

    const fromDate = todayInLima(new Date());
    const window = { fromDate, toDate: addDays(fromDate, WINDOW_DAYS) };
    let result;
    try {
      result = await attendance.listUpcomingConfirmations(window);
    } catch {
      // The adapter never rejects; if it does, the screen must not wait for ever.
      result = { ok: false };
    }
    if (latestRef.current !== mine) {
      return;
    }
    setState(result.ok ? { phase: 'done', rows: result.data, window } : { phase: 'failed' });
  }, [attendance]);

  useEffect(() => {
    if (attendance) {
      load();
    }
    return () => {
      latestRef.current += 1;
    };
  }, [attendance, load]);

  const view = useMemo(
    () => (state.phase === 'done' ? compareWithSchedule(state.rows, state.window, getSessionsForDate) : null),
    [state, getSessionsForDate],
  );

  if (!attendance) {
    return null;
  }

  return (
    <section className="admin-attendance" aria-labelledby={titleId}>
      <h2 className="heading-sm admin-attendance__title" id={titleId}>{ADMIN_ATTENDANCE_TITLE}</h2>
      {state.phase === 'loading' && (
        <p className="text-md admin-attendance__status" role="status">{LOADING_ATTENDEES}</p>
      )}
      {state.phase === 'failed' && (
        <div className="admin-attendance__failure">
          <p className="text-md admin-attendance__alert" role="alert">{ADMIN_READ_ERROR}</p>
          <button type="button" className="text-sm admin-attendance__retry" onClick={load}>
            {RETRY}
          </button>
        </div>
      )}
      {view?.degraded && (
        <p className="text-md admin-attendance__alert" role="alert">{SCHEDULE_COMPARE_ERROR}</p>
      )}
      {view && state.rows.length === 0 && (
        <p className="text-md admin-attendance__status">{NO_ATTENDEES}</p>
      )}
      {view && state.rows.length > 0 && view.classes.length > 0 && (
        <>
          <WeekCounters classes={view.classes} degraded={view.degraded} />
          <ClassesView classes={view.classes} query={query} onQuery={setQuery} />
        </>
      )}
      {view && <MismatchList rows={view.mismatched} />}
    </section>
  );
}
