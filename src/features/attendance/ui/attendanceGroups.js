/**
 * How the administrator's week of classes is grouped and searched (odd/tasks/
 * admin-polish S10, S11). A class is `{ key, info, teacherName, rows }`, as the page
 * builds it, and the classes come in date and start order.
 */
import {
  addDays, isIsoDate, limaInstant, todayInLima,
} from '../../../shared/limaCalendar';
import { DATE_UNAVAILABLE, NO_TEACHER, dayLabel } from './attendanceCopy';

// "maria" finds "María".
const fold = (text) => (text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// A day's key is its date, which is what the address carries; a stored date that is
// no calendar day never goes into the address, all of them share one neutral group.
const GROUP_OF = {
  day: ({ info }) => {
    const label = dayLabel(info.classDate);
    return { key: isIsoDate(info.classDate) ? info.classDate : DATE_UNAVAILABLE, label };
  },
  genre: ({ info }) => ({ key: info.genreName, label: info.genreName }),
  teacher: ({ teacherName }) => {
    const label = teacherName ?? NO_TEACHER;
    return { key: label, label };
  },
};

/**
 * The classes by day, genre or teacher: `[{ key, label, classes }]`. Days keep the
 * order of the week; genres and teachers go alphabetically.
 */
export function groupClasses(classes, by) {
  const groups = new Map();
  classes.forEach((item) => {
    const { key, label } = GROUP_OF[by](item);
    if (!groups.has(key)) groups.set(key, { key, label, classes: [] });
    groups.get(key).classes.push(item);
  });
  const list = [...groups.values()];
  return by === 'day' ? list : list.sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

/**
 * The classes a search keeps, each with the confirmations to name (`shown`): all of
 * them when the class or its teacher matches, else only the members who match.
 * Neither case nor accents count; an empty search keeps everything.
 */
export function searchClasses(classes, query) {
  const needle = fold(query.trim());
  return classes.flatMap((item) => {
    const classMatches = [item.info.genreName, item.teacherName]
      .some((text) => fold(text).includes(needle));
    if (!needle || classMatches) return [{ ...item, shown: item.rows }];
    const shown = item.rows.filter((row) => fold(row.fullName).includes(needle));
    return shown.length > 0 ? [{ ...item, shown }] : [];
  });
}

// When a class ends; one that ends past midnight ends the next day.
function endOf({ classDate, startTime, endTime }) {
  return limaInstant(endTime <= startTime ? addDays(classDate, 1) : classDate, endTime);
}

const endsAfter = (item, now) => {
  try {
    return endOf(item.info) > now;
  } catch {
    // A stored time that cannot be read is never the class of the moment.
    return false;
  }
};

/**
 * The class a focused group opens on (S12), from `classes` in time order: by day,
 * today's class in progress or the next one today; otherwise, or once today's
 * classes are over, the first. `now` is a Date.
 */
export function openingClass(classes, by, now) {
  const today = todayInLima(now);
  const current = by === 'day'
    && classes.find((item) => item.info.classDate === today && endsAfter(item, now));
  return current || classes[0];
}

export const peopleIn = (classes) => classes.reduce((sum, item) => sum + item.rows.length, 0);
