import * as academy from './index';
import { addDays, todayInLima, weekdayOf } from '../shared/limaCalendar';

/**
 * @typedef {object} EnrichedSession
 * @property {string} id
 * @property {object} day    resolved day entity
 * @property {object} slot   resolved time slot entity
 * @property {object} genre  resolved genre entity
 * @property {object|null} teacher resolved teacher entity, when the class has one
 */

const DAYS_OF_WEEK = [0, 1, 2, 3, 4, 5, 6];

/**
 * Builds the derived views over a set of academy entities.
 *
 * Takes its data rather than reaching for the module so the views can be
 * exercised against a deliberately sparse fixture: the real dataset cannot
 * cover a closed day or a double-booked hour without inventing classes.
 *
 * Sessions of the catalog carry the `date` they happen on (odd/tasks/admin-polish
 * S13); the static academy.json has none and repeats by weekday. `getToday` names
 * the start of the rolling week for the dated ones and is read at each call.
 */
export function createSelectors(data, getToday = () => todayInLima(new Date())) {
  const {
    days, timeSlots, sessions, getDayById, getTimeSlotById, getGenreById, getTeacherById,
    getTeachersByGenreId, holidays = [],
  } = data;

  const byStart = (a, b) => a.slot.start.localeCompare(b.slot.start);

  function enrich(session) {
    const day = getDayById(session.dayId);
    const slot = getTimeSlotById(session.slotId);
    const genre = getGenreById(session.genreId);

    // A session referencing something that does not exist is dropped rather
    // than rendered half-blank. The academy.json test makes that unreachable
    // for committed data, but generated data reaches this at runtime.
    if (!day || !slot || !genre) return null;

    return {
      ...session,
      day,
      slot,
      genre,
      teacher: session.teacherId ? getTeacherById(session.teacherId) ?? null : null,
      // Who gives this class instead of the titular, who stays named (teacher-replacements S4).
      replacement: session.replacementTeacherId
        ? getTeacherById(session.replacementTeacherId) ?? null
        : null,
    };
  }

  let enrichedCache = null;

  function allEnriched() {
    if (!enrichedCache) enrichedCache = sessions.map(enrich).filter(Boolean);
    return enrichedCache;
  }

  const isDated = () => allEnriched().some((session) => session.date);

  /**
   * Classes on one calendar date, earliest first. Dated content answers by the
   * date; content without dates by the weekday of that date.
   *
   * @param {string} isoDate
   * @returns {EnrichedSession[]}
   */
  function getSessionsForDate(isoDate) {
    const dated = isDated();
    const weekday = weekdayOf(isoDate);
    return allEnriched()
      .filter((session) => (dated ? session.date === isoDate : session.day.weekday === weekday))
      .sort(byStart);
  }

  /**
   * Classes on one calendar weekday, earliest first. Dated content gives the
   * ones of that weekday's date in today..today+6, the week the schedule shows.
   * A day the academy is closed returns [] — that is data, not an error.
   *
   * @param {number} weekday 0 is Sunday, matching Date#getDay()
   * @returns {EnrichedSession[]}
   */
  function getSessionsForWeekday(weekday) {
    if (!isDated()) {
      return allEnriched()
        .filter((session) => session.day.weekday === weekday)
        .sort(byStart);
    }
    const today = getToday();
    const date = addDays(today, (weekday - weekdayOf(today) + 7) % 7);
    return getSessionsForDate(date);
  }

  /**
   * Teachers with at least one class in the published schedule.
   *
   * Who currently teaches is answered by the schedule itself, so nobody has to
   * keep a second list in step: a teacher who stops appearing stops being
   * current, on the next import, with no edit anywhere.
   *
   * @returns {Set<string>}
   */
  function getActiveTeacherIds() {
    return new Set(
      allEnriched()
        .map((session) => session.teacher?.id)
        .filter(Boolean),
    );
  }

  /**
   * The soonest day that actually holds classes, starting from `fromWeekday`.
   *
   * The landing page answers "what can I dance today?" and must answer it on a
   * Sunday too, so a closed day rolls forward rather than rendering an empty
   * state. Eight steps cover the whole week and the same weekday after it; if
   * none of them hold a class the schedule is unpublished and the caller gets
   * null.
   *
   * With `fromDate` (the ISO date of `fromWeekday`) the search is about
   * concrete dates, and a holiday holds no classes. The eighth step is there
   * for a week whose only open day is a holiday. Without it the call only
   * knows weekdays and ignores holidays.
   *
   * @param {number} fromWeekday 0 is Sunday, matching Date#getDay()
   * @param {string} [fromDate] ISO date that falls on `fromWeekday`
   * @returns {{day: object, sessions: EnrichedSession[], isToday: boolean}|null}
   */
  function getNextOpenDay(fromWeekday, fromDate = null) {
    const holidayDates = new Set(holidays.map((holiday) => holiday.day));
    // With a date the day's own classes count: a course may start later this week.
    const listOf = (weekday, step) => (fromDate === null
      ? getSessionsForWeekday(weekday)
      : getSessionsForDate(addDays(fromDate, step)));

    for (let step = 0; step < 8; step += 1) {
      const weekday = (fromWeekday + step) % 7;
      const closed = fromDate !== null && holidayDates.has(addDays(fromDate, step));
      const daySessions = closed ? [] : listOf(weekday, step);

      if (daySessions.length > 0) {
        return { day: daySessions[0].day, sessions: daySessions, isToday: step === 0 };
      }
    }

    return null;
  }

  /**
   * Days that hold at least one class, in display order.
   *
   * The academy currently teaches Monday to Friday, so the week view shows
   * five columns. Adding a Saturday class adds its column; this is derived,
   * never configured.
   *
   * @returns {object[]}
   */
  function getActiveDays() {
    const used = new Set(allEnriched().map((session) => session.day.id));
    return days.filter((day) => used.has(day.id));
  }

  /**
   * Time slots that hold at least one class, so the grid never renders a row
   * that is empty across every day.
   */
  function getActiveTimeSlots() {
    const used = new Set(allEnriched().map((session) => session.slot.id));
    return timeSlots.filter((slot) => used.has(slot.id));
  }

  /**
   * One row per active time slot, one column per day in display order.
   *
   * Every cell is an array. An empty array means no class, which is the normal
   * case and needs no special handling by the caller; more than one entry means
   * concurrent classes in different rooms.
   *
   * @returns {EnrichedSession[][][]}
   */
  function buildWeekMatrix() {
    const activeSlots = getActiveTimeSlots();
    // Dated content spans eight dates: the weekday shows once, as in the schedule.
    const enriched = DAYS_OF_WEEK.flatMap((weekday) => getSessionsForWeekday(weekday));

    return activeSlots.map((slot) => days.map((day) => enriched.filter(
      (session) => session.slot.id === slot.id && session.day.id === day.id,
    )));
  }

  /** Whether any class at all is published. */
  function hasPublishedSchedule() {
    return allEnriched().length > 0;
  }

  /**
   * The teachers of a genre who are actually teaching it this month.
   *
   * A teacher keeps their genreIds after they stop appearing in the schedule,
   * so the plain lookup answers "who has ever been linked to this style". The
   * faculty page shows only who is dictating now, and the class pages saying
   * something different is the site contradicting itself.
   */
  function getActiveTeachersByGenreId(genreId) {
    const active = getActiveTeacherIds();

    return getTeachersByGenreId(genreId).filter((teacher) => active.has(teacher.id));
  }

  /** The genres with at least one class on the published schedule. */
  function getScheduledGenreIds() {
    return new Set(allEnriched().map((session) => session.genre.id));
  }

  /** Whether this genre is being dictated at all right now. */
  function isGenreScheduled(genreId) {
    return getScheduledGenreIds().has(genreId);
  }

  /**
   * Genres split into the ones on the schedule and the ones not yet on it.
   *
   * A style with no hour is not a mistake: the academy lists one before it can
   * staff it, so nothing is hidden and nothing is invented. But a visitor
   * scanning the page is looking for something they can attend this week, and
   * putting the running classes first answers that without taking anything
   * away from the rest.
   *
   * The order inside each group is the caller's, which is the spreadsheet's —
   * this decides the grouping, never the sequence within it.
   */
  function groupGenresBySchedule(list) {
    const scheduled = getScheduledGenreIds();

    return {
      scheduled: list.filter((genre) => scheduled.has(genre.id)),
      upcoming: list.filter((genre) => !scheduled.has(genre.id)),
    };
  }

  return {
    getSessionsForDate,
    getSessionsForWeekday,
    getNextOpenDay,
    getActiveTeacherIds,
    getActiveTeachersByGenreId,
    getActiveDays,
    getActiveTimeSlots,
    buildWeekMatrix,
    hasPublishedSchedule,
    getScheduledGenreIds,
    isGenreScheduled,
    groupGenresBySchedule,
  };
}

const selectors = createSelectors(academy);

export const {
  getSessionsForDate,
  getSessionsForWeekday,
  getNextOpenDay,
  getActiveTeacherIds,
  getActiveTeachersByGenreId,
  getActiveDays,
  getActiveTimeSlots,
  buildWeekMatrix,
  hasPublishedSchedule,
  getScheduledGenreIds,
  isGenreScheduled,
  groupGenresBySchedule,
} = selectors;
