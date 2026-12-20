/**
 * The short words of the attendance screens of the member and the teacher, as their mockups write
 * them (Publico-Cuenta, Profesor-MisClases): "Lun 10 de diciembre", "lunes y miércoles, 19:00".
 */
import { weekdayOf } from '../../../../shared/limaCalendar';

const SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const monthFormat = new Intl.DateTimeFormat('es-PE', { month: 'long', timeZone: 'UTC' });
const month = (isoDate) => monthFormat.format(new Date(`${isoDate}T00:00:00Z`)).toLowerCase();
const dayNumber = (isoDate) => Number(isoDate.slice(8, 10));

/** "Lun 10 de diciembre". */
export const shortDay = (isoDate) => (
  `${SHORT[weekdayOf(isoDate)]} ${dayNumber(isoDate)} de ${month(isoDate)}`
);

/** "miércoles 16": the weekday and the day of the month, as the postponement notes write it. */
export const weekdayAndNumber = (isoDate) => `${LONG[weekdayOf(isoDate)]} ${dayNumber(isoDate)}`;

/** "10 de diciembre". */
export const dayAndMonth = (isoDate) => `${dayNumber(isoDate)} de ${month(isoDate)}`;

/** "Lunes 21 de diciembre de 2026". */
export const longDay = (isoDate) => {
  const weekday = LONG[weekdayOf(isoDate)];
  return `${weekday[0].toUpperCase()}${weekday.slice(1)} ${dayAndMonth(isoDate)} de ${isoDate.slice(0, 4)}`;
};

const join = (names) => (names.length < 2
  ? names.join('')
  : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`);

/**
 * "lunes y miércoles, 19:00": the weekdays of a cycle's slots (Monday first), grouped by time;
 * groups with other times follow after "; ". `withEnd` adds the end: "19:00 a 20:30".
 */
export function slotsText(slots, { withEnd = false } = {}) {
  const groups = new Map();
  [...slots].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7)).forEach((slot) => {
    const time = withEnd
      ? `${slot.startsAt.slice(0, 5)} a ${slot.endsAt.slice(0, 5)}`
      : slot.startsAt.slice(0, 5);
    groups.set(time, [...(groups.get(time) ?? []), LONG[slot.weekday]]);
  });
  return [...groups].map(([time, names]) => `${join(names)}, ${time}`).join('; ');
}
