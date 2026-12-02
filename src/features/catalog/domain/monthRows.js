/**
 * Month-by-month accounting of a cycle (odd/tasks/course-cycles S2, S4, S5).
 * Rows are computed, never stored; dates are ISO strings on the Lima calendar.
 */
import { addDays } from '../../../shared/limaCalendar';
import { cycleSessions, endOfMonth } from './cycles';

const FOLD_BELOW_DAYS = 7;

/** The cycle covering an ISO date, or null. */
export function cycleOn(cycles, isoDate) {
  return cycles.find(
    (c) => c.startsOn <= isoDate && (c.endsOn === null || c.endsOn >= isoDate),
  ) ?? null;
}

function daysIn(from, to) {
  return (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
}

function segmentsOf(startsOn, lastDay) {
  const segments = [];
  for (let from = startsOn; from <= lastDay; from = addDays(endOfMonth(from), 1)) {
    const monthEnd = endOfMonth(from);
    const to = monthEnd < lastDay ? monthEnd : lastDay;
    const month = from.slice(0, 7);
    segments.push({
      month, from, to, days: daysIn(from, to),
    });
  }
  return segments;
}

// Merges segment `a` into `b`, which keeps its own month label (S4 fold).
function join(a, b) {
  return {
    month: b.month,
    from: a.from < b.from ? a.from : b.from,
    to: a.to > b.to ? a.to : b.to,
    days: a.days + b.days,
  };
}

// The cycle's month segments after the S4 fold (see monthRows).
function foldedSegments(cycle, until) {
  const lastDay = cycle.endsOn ?? endOfMonth(until ?? cycle.startsOn);
  let segs = segmentsOf(cycle.startsOn, lastDay);
  const short = (s) => s.days < FOLD_BELOW_DAYS;
  if (segs.length === 2 && short(segs[0]) && short(segs[1])) {
    const [a, b] = segs;
    segs = [a.days > b.days ? join(b, a) : join(a, b)];
  }
  if (segs.length > 1 && short(segs[0])) segs = [join(segs[0], segs[1]), ...segs.slice(2)];
  if (segs.length > 1 && short(segs[segs.length - 1])) {
    segs = [...segs.slice(0, -2), join(segs[segs.length - 1], segs[segs.length - 2])];
  }
  return segs;
}

/**
 * The month a cycle counts in ('YYYY-MM'): the label of its first month row,
 * so a first stretch shorter than 7 days counts with the next month (a cycle
 * from 28 December to 31 January is January). The database's
 * `private.cycle_month` applies the same rule to pick a package's month.
 */
export function cycleMonth(cycle) {
  return foldedSegments(cycle)[0].month;
}

/**
 * One row per calendar month the cycle covers, with the S4 fold rule (owner
 * chose option 2, pending the client): a first or last month holding fewer
 * than 7 days of the cycle joins its neighbour and takes its label. When
 * both ends of a two-month cycle are short, the month with more days labels
 * the row (the later one on a tie). `until` only bounds an open cycle.
 */
export function monthRows(cycle, holidays, { until } = {}) {
  return foldedSegments(cycle, until).map(({ month, from, to }) => {
    const classes = cycleSessions({
      cycle: { startsOn: from, endsOn: to }, slots: cycle.slots, holidays,
    });
    return {
      month,
      from,
      to,
      classes,
      classCount: classes.length,
      monthlyPrice: cycle.monthlyPrice,
      slots: cycle.slots,
    };
  });
}

/** The proposed next cycle, or null while the previous one is open (S2). */
export function nextCycleFrom(previous) {
  if (!previous.endsOn) return null;
  const startsOn = addDays(previous.endsOn, 1);
  return {
    startsOn,
    endsOn: endOfMonth(startsOn),
    monthlyPrice: previous.monthlyPrice,
    slots: previous.slots,
  };
}

/** S5: ask the course price only when the first cycle spans more than one month row. */
export function asksCoursePrice({ courseEndsOn, firstCycle }) {
  return Boolean(courseEndsOn && firstCycle.endsOn) && monthRows(firstCycle, [], {}).length > 1;
}
