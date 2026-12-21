/** The copy of the payments to teachers screen; the words of a payment are the rents' ones. */
import { weekdayOf } from '../../../shared/limaCalendar';
import { formatPrice, monthLabel } from '../../rentals/ui/rentalsAdminCopy';

export * from '../../rentals/ui/rentalsAdminCopy';

export const TITLE = 'Pagos a profesores';
export const LEAD = 'Las clases que dictó cada profesor en el mes y lo que le pagaste.';
export const PHONE_SUBTITLE = 'Clases dictadas y pagos del mes';
export const PANEL_SUBTITLE = 'Clases dictadas y pagos del mes';
export const MONTHS_LEGEND = 'Mes';
export const LOAD_ERROR = 'No pudimos cargar los pagos a profesores. Inténtalo de nuevo.';
export const UNKNOWN_TEACHER = 'Profesor fuera del catálogo';
export const UNKNOWN_COURSE = 'Curso fuera del catálogo';
export const NO_TEACHERS = 'Todavía no hay profesores.';
export const nothingIn = (month) => `Ningún profesor tiene clases ni pagos en ${month}.`;

export const TEACHER_HEADER = 'Profesor';
export const COURSE_HEADER = 'Clases de cursos';
export const SINGLE_HEADER = 'Clases sueltas';
export const paidHeader = (month) => `Pagado en ${month}`;
export const tableCaption = (month) => `Clases dictadas y pagos de ${month}, por profesor`;
export const totalOf = (month) => `Total de ${month}`;
export const totalPaidIn = (month) => `Total pagado en ${month}`;
export const NONE = 'Ninguna';
export const NO_PAYMENTS_YET = 'Sin pagos';
export const OPEN = 'Abrir';
export const openLabel = (name) => `Abrir clases y pagos de ${name}`;
export const replacedCount = (count) => `${count} en reemplazo`;
export const idleTitle = (count) => `${count} ${count === 1 ? 'profesor' : 'profesores'} sin clases ni pagos`;
export const idleLabel = (month) => `Profesores sin clases ni pagos en ${month}`;

export const classes = (count) => `${count} ${count === 1 ? 'clase' : 'clases'}`;
export const duration = (minutes) => [
  minutes >= 60 && `${Math.floor(minutes / 60)} h`, minutes % 60 > 0 && `${minutes % 60} min`,
].filter(Boolean).join(' ');
export const singles = (count, minutes) => (count ? `${classes(count)} · ${duration(minutes)}` : NONE);
export const courseLine = (count, replaced) => `${classes(count)} de cursos${replaced ? `, ${replacedCount(replaced)}` : ''}`;
export const singleLine = (count, minutes) => `${count} ${count === 1 ? 'clase suelta' : 'clases sueltas'} · ${duration(minutes)}`;
export const paidPill = (cents) => (cents === null ? NO_PAYMENTS_YET : `Pagado: ${formatPrice(cents / 100)}`);

// "diciembre" for '2026-12'.
export const monthName = (month) => monthLabel(month).split(' ')[0].toLowerCase();

const SHORT_DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dayNumber = (date) => Number(date.slice(8));
/** "Mié 2" */
export const shortDay = (date) => `${SHORT_DAYS[weekdayOf(date)]} ${dayNumber(date)}`;
const longDay = (date) => `${DAYS[weekdayOf(date)]} ${dayNumber(date)}`;
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const chipOfSingle = (date, startsAt, endsAt) => `${shortDay(date)}, ${startsAt} a ${endsAt}`;
export const upToToday = (today) => `Hasta hoy, ${longDay(today)} de ${monthName(today.slice(0, 7))}. Solo clases ya terminadas.`;
export const wholeMonth = (from, to) => `Del ${dayNumber(from)} al ${dayNumber(to)} de ${monthName(from.slice(0, 7))}.`;

export const panelTitle = (name) => `Pagos a ${name}`;
export const TAUGHT_TITLE = 'Clases que dictó';
export const FROM_COURSES = 'De cursos';
export const SINGLE_TILE = 'Sueltas';
export const taughtLabel = (month) => `Clases que dictó en ${month}`;
export const datesLabel = (name, month) => `Fechas de ${name} en ${month}`;
export const SINGLE_CLASS = 'Clase suelta';
export const POSTPONED = 'Postergada';
export const REPLACEMENT = 'Reemplazo';
export const wasThe = (date, original) => {
  const other = original.slice(0, 7) === date.slice(0, 7) ? '' : ` de ${monthName(original.slice(0, 7))}`;
  return `${capital(longDay(date))}: era la del ${longDay(original)}${other}`;
};
export const titular = (name) => `Titular: ${name}`;
export const titularOn = (date, name) => `${capital(longDay(date))}: ${titular(name)}`;
export const NOT_COUNTED = 'No cuentan';
export const NOT_COUNTED_LABEL = 'Clases que no cuentan';
export const notCountedHint = (name) => `Clases de ${name.split(' ')[0]} que dictó otra persona. Cuentan para quien las dictó.`;
export const taughtBy = (name) => `La dictó ${name}`;
export const reason = (note) => `Motivo: ${note}`;

export const paymentsOf = (month) => `Pagos de ${month}`;
export const registerIn = (month) => `Registrar un pago de ${month}`;
export const TEACHER_AMOUNT_HINT = 'Lo que acordaste. El sistema no lo calcula.';
export const AMOUNT_PLACEHOLDER = '0.00';
export const TEACHER_AMOUNT_INVALID = 'Escribe un monto mayor que cero, sin separador de miles. Ejemplo: 1200.50.';
export const willBeOrPaid = (paidCents, added) => (added > 0
  ? `Quedará pagado: ${formatPrice((paidCents + added) / 100)}`
  : `Pagado: ${formatPrice(paidCents / 100)}`);
