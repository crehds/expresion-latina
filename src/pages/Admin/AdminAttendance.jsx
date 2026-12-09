/**
 * The attendance overview of the admin frame (odd/tasks/business-model-d4-attendance S2, S3, as
 * the approved mockup draws it): the course classes of the week with their counts and, apart,
 * the confirmations whose class left the schedule
 * (Spec: Schedule Changes, odd/tasks/admin-polish S14), who to contact. The frame brings the
 * heading of the area and the landmark, so this one adds only its own level 2 heading.
 *
 * It reads the confirmations from Monday of this week to a week on from today in Lima as soon as
 * it opens, and again on "Reintentar". A failed read shows one fixed alert and nothing the
 * backend said. The answer is compared with the classes the current schedule produces for the
 * same days: those that match none are listed under who to contact. The comparison fails for the
 * whole list on one malformed confirmation, on purpose: the page then says it could not compare,
 * and lists no mismatch. Without an attendance adapter (the backend is off) it renders nothing.
 */
import {
  useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
} from 'react';

import { AdminBar, SlideOver, useAdminBar } from '../../components';
import usePeopleAdmin from '../../features/people/composition/usePeopleAdmin';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import { occurrenceKey } from '../../features/attendance/domain/occurrences';
import { flagScheduleMismatch, scheduledOccurrences } from '../../features/attendance/domain/scheduleMatch';
import {
  ADMIN_ATTENDANCE_TITLE,
  ADMIN_READ_ERROR,
  LOADING_ATTENDEES,
  MISMATCH_TITLE,
  RETRY,
  SCHEDULE_COMPARE_ERROR,
} from '../../features/attendance/ui/attendanceCopy';
import MismatchList from '../../features/attendance/ui/MismatchList';
import CourseClasses from '../../features/courseAttendance/ui/admin/CourseClasses';
import BackendContext from '../../shared/backend/BackendContext';
import { addDays, todayInLima, weekdayOf } from '../../shared/limaCalendar';

import './css/admin-attendance.css';

// A week on from today: how far ahead the confirmations (and their changes) are read.
const WINDOW_DAYS = 7;

const LOADING = { phase: 'loading' };

const NO_PEOPLE = new Map();

// The confirmations that match no class of the schedule, or none when the comparison cannot run
// (one malformed confirmation fails it for the whole list).
function compareWithSchedule(rows, { fromDate, toDate }, getSessionsForDate) {
  try {
    const scheduled = scheduledOccurrences(getSessionsForDate, fromDate, toDate);
    const { mismatched } = flagScheduleMismatch(rows, new Set(scheduled.keys()));
    return { degraded: false, mismatched };
  } catch {
    return { degraded: true, mismatched: [] };
  }
}

// Monday to Sunday of the week `today` falls in.
const weekOf = (today) => {
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  return { from: monday, to: addDays(monday, 6) };
};

export default function AdminAttendance() {
  const { services } = useContext(BackendContext);
  const attendance = services?.attendance ?? null;
  const { getSessionsForDate } = useContent();
  const peopleAdmin = usePeopleAdmin();
  const titleId = useId();
  const inBar = useAdminBar();
  // Account id to person id: the confirmations carry the account, the file is the person's.
  const [personIds, setPersonIds] = useState(NO_PEOPLE);
  const [state, setState] = useState(LOADING);
  const [sheet, setSheet] = useState(false);
  // Counts the reads, so that only the latest one may write its answer, and an
  // unmounted page writes none.
  const latestRef = useRef(0);
  const today = todayInLima(new Date());
  const week = weekOf(today);

  const load = useCallback(async () => {
    latestRef.current += 1;
    const mine = latestRef.current;
    setState(LOADING);

    const now = todayInLima(new Date());
    const { from, to } = weekOf(now);
    const window = { fromDate: from, toDate: [to, addDays(now, WINDOW_DAYS)].sort().pop() };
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

  // The people of the listed accounts only, read once per list; a failed read leaves every name
  // as plain text (no file to open). The ids travel as one sorted string so the effect below
  // reads again only when the set of accounts changes, not on every new array.
  const accountKey = view ? [...new Set(view.mismatched.map((r) => r.memberId))].sort().join(',') : '';
  useEffect(() => {
    if (!peopleAdmin || !accountKey) return undefined;
    let current = true;
    peopleAdmin.personIdsOf(accountKey.split(',')).then((result) => {
      if (current && result.ok) setPersonIds(new Map(result.data.map((p) => [p.accountId, p.id])));
    });
    return () => { current = false; };
  }, [peopleAdmin, accountKey]);

  if (!attendance) {
    return null;
  }

  return (
    <section className="admin-attendance" aria-labelledby={titleId}>
      {inBar ? <AdminBar title={ADMIN_ATTENDANCE_TITLE} titleId={titleId} /> : (
        <h2 className="heading-sm admin-attendance__title" id={titleId}>{ADMIN_ATTENDANCE_TITLE}</h2>
      )}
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
      <CourseClasses
        from={week.from}
        to={week.to}
        today={today}
        changedCount={view ? new Set(view.mismatched.map(occurrenceKey)).size : 0}
        onOpenChanged={() => setSheet(true)}
      />
      {/* The phone shows it in a sheet from the summary bar; the desktop, in the page. */}
      {view && (
        <div className="attendance-changed__inline"><MismatchList rows={view.mismatched} personIds={personIds} /></div>
      )}
      <SlideOver open={sheet} title={MISMATCH_TITLE} onClose={() => setSheet(false)}>
        {view && <MismatchList rows={view.mismatched} personIds={personIds} inSheet />}
      </SlideOver>
    </section>
  );
}
