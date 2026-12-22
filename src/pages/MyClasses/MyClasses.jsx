import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

import { Page } from '../../components';
import { useSession } from '../../features/accounts/composition/SessionProvider';
import startSession from '../../features/accounts/ui/startSession';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import { endOfMonth } from '../../features/catalog/domain/cycles';
import useCourseAttendance from '../../features/courseAttendance/composition/useCourseAttendance';
import { classEnded } from '../../features/courseAttendance/domain/courseAttendance';
import { shortDay, slotsText, weekdayAndNumber } from '../../features/courseAttendance/ui/account/attendanceWords';
import ClassRoster from '../../features/courseAttendance/ui/teacher/ClassRoster';
import {
  INTRO, LOADING, LOAD_FAILED, NO_CLASSES_TITLE, RETRY, TITLE, WHEN, holidaysLine, noClassesText,
  postponedFrom, postponedTo,
} from '../../features/courseAttendance/ui/teacher/teacherCopy';
import useIsTeacher from '../../features/courseAttendance/ui/teacher/useIsTeacher';
import useMySingleClasses from '../../features/singleClasses/composition/useMySingleClasses';
import SingleClassCard from '../../features/singleClasses/ui/teacher/SingleClassCard';
import { cycleMonthText } from '../../features/subscriptions/ui/account/accountSubscriptionsCopy';
import useCatalogNames from '../../features/subscriptions/ui/account/useCatalogNames';
import { todayInLima } from '../../shared/limaCalendar';
import NotFound from '../NotFound/NotFound';

import './css/my-classes.css';

const sameClass = (a, b) => a && b
  && a.courseId === b.courseId && a.date === b.date && a.startsAt === b.startsAt;

// Where and when a class happens: a moved one (odd/tasks/class-postponements) at its new place.
const shownOf = (c) => ({
  date: c.newDate ?? c.date, startsAt: c.newStartsAt ?? c.startsAt, endsAt: c.newEndsAt ?? c.endsAt,
});

const whenOf = (date, today) => {
  if (date === today) return WHEN.today;
  return date < today ? WHEN.past : WHEN.next;
};

/**
 * The academy teacher's classes of this month and who is in each (S6; mockup Profesor-MisClases).
 * Read-only: names and attendance, no contact data, nothing to mark. The database returns only the
 * teacher's own courses; an account that is not linked to a teacher gets the not-found page, as for
 * the admin area, and a visitor goes to sign in.
 */
export default function MyClasses() {
  const session = useSession();
  const { status, start } = session;
  const { pathname } = useLocation();
  const service = useCourseAttendance();
  const isTeacher = useIsTeacher(session);
  const { studio } = useContent();
  const names = useCatalogNames();
  const [now] = useState(() => new Date());
  const today = todayInLima(now);
  const [list, setList] = useState({ status: 'loading', classes: [] });
  const [picked, setPicked] = useState(null);
  const singleService = useMySingleClasses();
  const [singles, setSingles] = useState({ status: 'loading', classes: [] });
  const [pickedSingle, setPickedSingle] = useState(null);

  useEffect(() => { startSession({ start }); }, [start]);

  const load = useCallback(async () => {
    setList({ status: 'loading', classes: [] });
    const result = await service.summaries({ from: `${today.slice(0, 7)}-01`, to: endOfMonth(today) });
    setList(result.ok ? { status: 'ready', classes: result.data } : { status: 'error', classes: [] });
  }, [service, today]);

  useEffect(() => { if (isTeacher === true) load(); }, [isTeacher, load]);

  useEffect(() => {
    if (isTeacher !== true || !singleService) return;
    singleService.listClasses(`${today.slice(0, 7)}-01`, endOfMonth(today)).then((result) => {
      setSingles(result.ok ? { status: 'ready', classes: result.data } : { status: 'error', classes: [] });
    });
  }, [isTeacher, singleService, today]);

  if (status === 'signed-out' || (status === 'error' && !session.session)) {
    return <Navigate to="/login" replace state={{ from: pathname }} />;
  }
  if (status !== 'signed-in' || isTeacher === null) {
    return (
      <Page title={TITLE} className="my-classes">
        <p className="text-md my-classes__message" role="status">{LOADING}</p>
      </Page>
    );
  }
  if (isTeacher !== true) {
    return <NotFound />;
  }

  const { classes } = list;
  const singleClasses = singles.classes;
  const singleSelected = singleClasses.find((c) => c.id === pickedSingle)
    ?? singleClasses.find((c) => c.day >= today) ?? singleClasses[singleClasses.length - 1] ?? null;
  const upcoming = classes.find((c) => shownOf(c).date >= today)
    ?? classes[classes.length - 1] ?? null;
  const selected = classes.find((c) => sameClass(c, picked)) ?? upcoming;
  const courseName = (c) => names?.courses.get(c.courseId) ?? 'Clase';
  const catalog = names?.catalog;
  const slotsOf = (c) => {
    const cycle = catalog?.courseCycles.find((y) => y.course_id === c.courseId
      && y.starts_on <= c.date && (y.ends_on ?? c.date) >= c.date);
    return cycle ? slotsText(
      catalog.cycleSlots.filter((s) => s.cycle_id === cycle.id).map((s) => ({
        weekday: s.weekday, startsAt: s.starts_at, endsAt: s.ends_at,
      })),
      { withEnd: true },
    ) : '';
  };
  const holidays = holidaysLine((catalog?.holidays ?? [])
    .map((h) => h.day).filter((d) => d.startsWith(today.slice(0, 7))).sort());
  const courses = [...new Set(classes.map((c) => c.courseId))];

  return (
    <Page title={TITLE} lead={INTRO} className="my-classes">
      {list.status === 'loading' && <p className="text-md my-classes__message" role="status">{LOADING}</p>}
      {list.status === 'error' && (
        <>
          <p className="text-md my-classes__message" role="alert">{LOAD_FAILED}</p>
          <button type="button" className="auth-button my-classes__button" onClick={load}>{RETRY}</button>
        </>
      )}
      {list.status === 'ready' && classes.length === 0 && singleClasses.length === 0
        && (!singleService || singles.status !== 'loading') && (
        <section className="my-classes__card" aria-labelledby="my-classes-empty">
          <h2 className="heading-sm" id="my-classes-empty">{NO_CLASSES_TITLE}</h2>
          <p className="text-md">{noClassesText(studio?.whatsapp)}</p>
        </section>
      )}
      {selected && (
        <div className="my-classes__body">
          <section className="my-classes__card" aria-labelledby="my-classes-list">
            <h2 className="heading-sm" id="my-classes-list">{cycleMonthText(today.slice(0, 7))}</h2>
            {courses.map((courseId) => {
              const group = classes.filter((c) => c.courseId === courseId);
              // A moved class also leaves its original day in the list, struck, in this month.
              const items = group.flatMap((c) => [
                ...(c.newDate && c.date.startsWith(today.slice(0, 7))
                  ? [{ c, was: true, ...c }] : []),
                { c, was: false, ...shownOf(c) },
              ]).sort((a, b) => `${a.date} ${a.startsAt}`.localeCompare(`${b.date} ${b.startsAt}`));
              const slots = slotsOf(group[0]);
              return (
                <div key={courseId} className="my-classes__group">
                  <p className="my-classes__course">
                    <strong>{courseName(group[0])}</strong>
                    {slots && (
                      <span className="my-classes__slots">{`${slots[0].toUpperCase()}${slots.slice(1)}`}</span>
                    )}
                  </p>
                  <ul className="my-classes__list">
                    {items.map(({
                      c, was, date, startsAt, endsAt,
                    }) => (was ? (
                      <li key={`was ${c.date} ${c.startsAt}`}>
                        <span className="my-classes__class my-classes__class--was">
                          <span className="my-classes__moved">{shortDay(date)}</span>
                          <span className="my-classes__when">{postponedTo(weekdayAndNumber(c.newDate))}</span>
                        </span>
                      </li>
                    ) : (
                      <li key={`${c.date} ${c.startsAt}`}>
                        <button
                          type="button"
                          className="my-classes__class"
                          aria-current={sameClass(c, selected) ? 'true' : undefined}
                          onClick={() => setPicked(c)}
                        >
                          <span className="my-classes__label">
                            <span>
                              {c.newDate && `${shortDay(date)} · ${startsAt} a ${endsAt}`}
                              {!c.newDate && (items.filter((o) => !o.was && o.date === date)
                                .length > 1
                                ? `${shortDay(date)} · ${startsAt}` : shortDay(date))}
                            </span>
                            {c.newDate && (
                              <span className="my-classes__from">{postponedFrom(weekdayAndNumber(c.date))}</span>
                            )}
                          </span>
                          <span className="my-classes__when">{whenOf(date, today)}</span>
                        </button>
                      </li>
                    )))}
                  </ul>
                </div>
              );
            })}
            {holidays && <p className="my-classes__note">{holidays}</p>}
          </section>
          <ClassRoster
            key={`${selected.courseId} ${selected.date} ${selected.startsAt}`}
            summary={selected}
            title={courseName(selected)}
            today={today}
            ended={classEnded({
              date: shownOf(selected).date, endsAt: shownOf(selected).endsAt, now,
            })}
          />
        </div>
      )}
      {singles.status === 'error' && (
        <p className="text-md my-classes__message" role="alert">{LOAD_FAILED}</p>
      )}
      {singleSelected && (
        <div className="my-classes__single">
          {singleClasses.length > 1 && (
            <ul className="my-classes__list my-classes__card" aria-label="Clases sueltas del mes">
              {singleClasses.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="my-classes__class"
                    aria-current={c.id === singleSelected.id ? 'true' : undefined}
                    onClick={() => setPickedSingle(c.id)}
                  >
                    <span>{`${c.name} · ${shortDay(c.day)}`}</span>
                    <span className="my-classes__when">{whenOf(c.day, today)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <SingleClassCard
            key={singleSelected.id}
            singleClass={singleSelected}
            when={whenOf(singleSelected.day, today)}
          />
        </div>
      )}
    </Page>
  );
}
