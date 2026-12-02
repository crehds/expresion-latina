/**
 * What the public web offers (odd/tasks/business-model-d3-people S7): the full cycle of a course
 * or of a package, with its classes and price. The rules are the domain's (`offeredCycle`,
 * `offeredPackageMonth`: the earliest cycle not yet started, open cycles never offered); this
 * only reads the catalog rows and words the result.
 *
 * `started` says the cycle running now has started, so the screens add the WhatsApp line for the
 * classes that are left. A course whose offered cycle has no price is not offered: the database
 * would refuse the request.
 */
import { todayInLima } from '../../../../shared/limaCalendar';
import { cycleSessions } from '../../../catalog/domain/cycles';
import { cycleMonth } from '../../../catalog/domain/monthRows';
import {
  cycleStarted, holidaysOnClassDays, offeredCycle, offeredPackageMonth,
} from '../../domain/subscriptions';

const hhmm = (time) => time.slice(0, 5);
const SHORT_DAY = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];
const utc = (isoDate) => new Date(`${isoDate}T00:00:00Z`);
const format = (options) => new Intl.DateTimeFormat('es-PE', { ...options, timeZone: 'UTC' });
const monthLong = { format: (d) => format({ month: 'long' }).format(d).toLowerCase() };
const monthYear = { format: (d) => format({ month: 'long', year: 'numeric' }).format(d).toLowerCase() };
const weekdayShort = format({ weekday: 'short' });
const weekdayLong = { format: (d) => format({ weekday: 'long' }).format(d).toLowerCase() };
const dayNumber = (isoDate) => String(Number(isoDate.slice(8)));

const joinY = (items) => (items.length < 2
  ? items.join('')
  : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`);

/** "Lun y Mié 19:00–20:30", one group per distinct hours. */
function whenText(slots) {
  const groups = new Map();
  slots.forEach((slot) => {
    const hours = `${hhmm(slot.startsAt)}–${hhmm(slot.endsAt)}`;
    groups.set(hours, [...(groups.get(hours) ?? []), slot.weekday]);
  });
  return [...groups].map(([hours, days]) => {
    const names = MONDAY_FIRST.filter((d) => days.includes(d)).map((d) => SHORT_DAY[d]);
    return `${joinY(names)} ${hours}`;
  }).join(' · ');
}

const lower = (text) => text.replace(/\.$/, '').toLowerCase();

/**
 * "mié 2, lun 7 de diciembre."; a cycle that crosses months names each month:
 * "lun 28, mié 30 de diciembre; lun 4 de enero."
 */
function datesText(classes) {
  if (classes.length === 0) return '';
  const months = [];
  classes.forEach((c) => {
    const month = c.date.slice(0, 7);
    if (months.at(-1)?.month !== month) months.push({ month, days: [] });
    months.at(-1).days.push(`${lower(weekdayShort.format(utc(c.date)))} ${dayNumber(c.date)}`);
  });
  return `${months.map(({ month, days }) => `${days.join(', ')} de ${monthLong.format(utc(`${month}-01`))}`).join('; ')}.`;
}

const skippedText = (holiday) => (
  `El ${weekdayLong.format(utc(holiday.day))} ${dayNumber(holiday.day)} de ${monthLong.format(utc(holiday.day))}`
  + ' es feriado: no hay clase.'
);

export default function buildOffers({ rows, packages = [], now }) {
  const today = todayInLima(now);
  const genreName = new Map(rows.genres.map((g) => [g.id, g.name]));
  const holidays = rows.holidays.map((h) => ({ day: h.day, name: h.name }));

  const cyclesOf = (courseId) => rows.courseCycles
    .filter((cycle) => cycle.course_id === courseId)
    .map((cycle) => ({
      id: cycle.id,
      startsOn: cycle.starts_on,
      endsOn: cycle.ends_on,
      price: cycle.monthly_price,
      slots: rows.cycleSlots
        .filter((slot) => slot.cycle_id === cycle.id)
        .map((slot) => ({
          weekday: slot.weekday, startsAt: hhmm(slot.starts_at), endsAt: hhmm(slot.ends_at),
        })),
    }));

  const startedNow = (cycles) => cycles.some((cycle) => cycle.endsOn
    && cycle.startsOn <= today && today <= cycle.endsOn
    && cycleStarted({ classes: cycleSessions({ cycle, slots: cycle.slots, holidays }), now }));

  // One cycle of a course, worded: its classes, the holidays that cost a class, its days.
  const part = (course, cycle) => {
    const classes = cycleSessions({ cycle, slots: cycle.slots, holidays });
    return {
      name: course.name,
      classes,
      when: whenText(cycle.slots),
      datesText: datesText(classes),
      skipped: holidaysOnClassDays({ cycle, slots: cycle.slots, holidays }).map(skippedText),
    };
  };

  const courses = rows.courses.map((row) => {
    const name = [genreName.get(row.genre_id), row.level].filter(Boolean).join(' · ');
    const cycles = cyclesOf(row.id);
    const cycle = offeredCycle({ cycles, holidays, now });
    if (!cycle || cycle.price === null || cycle.price === undefined) return null;
    return {
      id: row.id,
      genreId: row.genre_id,
      ...part({ name }, cycle),
      price: Number(cycle.price),
      cycleLabel: monthYear.format(utc(`${cycleMonth(cycle)}-01`)),
      started: startedNow(cycles),
    };
  }).filter(Boolean);

  const courseName = new Map(rows.courses.map((row) => [
    row.id, [genreName.get(row.genre_id), row.level].filter(Boolean).join(' · '),
  ]));

  const packageOffers = packages.map((pack) => {
    const all = pack.courseIds.map((id) => cyclesOf(id));
    const offered = pack.courseIds.length > 0
      && offeredPackageMonth({ courses: all.map((cycles) => ({ cycles, holidays })), now });
    if (!offered) return null;
    const parts = offered.cycles.map(
      (cycle, i) => part({ name: courseName.get(pack.courseIds[i]) }, cycle),
    );
    return {
      id: pack.id,
      name: pack.name,
      price: Number(pack.monthlyPrice),
      cycleLabel: monthYear.format(utc(`${offered.month}-01`)),
      parts,
      classes: parts.flatMap((p) => p.classes),
      started: all.some(startedNow),
    };
  }).filter(Boolean);

  return { courses, packages: packageOffers };
}
