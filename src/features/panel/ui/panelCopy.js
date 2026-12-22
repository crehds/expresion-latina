/** The words of the monitoring panel, as the approved mockup writes them. */
import { weekdayOf } from '../../../shared/limaCalendar';
import { monthOption } from '../../rentals/ui/rentalsAdminCopy';
import { duration, monthName } from '../../teacherPayments/ui/teacherPaymentsCopy';

export { monthName, monthOption };

export const TITLE = 'Panel';
export const LOADING = 'Cargando…';
export const loadError = (what) => `No pudimos cargar ${what}. Inténtalo de nuevo.`;

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const dayNumber = (date) => Number(date.slice(8));
const dayOfMonth = (date) => `${dayNumber(date)} de ${monthName(date.slice(0, 7))}`;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const joined = (items) => (items.length < 2
  ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`);

/** "Jueves 24 de diciembre de 2026" */
export const todayLine = (today) => `${capital(DAYS[weekdayOf(today)])} ${dayOfMonth(today)} de ${today.slice(0, 4)}`;
export const money = (cents) => `S/\u00a0${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const percent = (value) => (value === null ? 'Sin inscritos' : `${value}\u00a0%`);

// Pendientes
export const PENDING = 'Pendientes';
export const NOTHING_PENDING = 'No hay nada pendiente.';
export const enrollmentsTitle = (n) => (n === 1 ? 'inscripción por confirmar' : 'inscripciones por confirmar');
export const oldestLine = (date) => `La más antigua es del ${dayOfMonth(date)}.`;
export const SEE_ENROLLMENTS = 'Ver inscripciones';
export const agreementsTitle = (n) => (n === 1 ? 'acuerdo por registrar' : 'acuerdos por registrar');
export const agreementsLine = (course, dates) => {
  if (dates.length === 1) return `${course}, clase del ${dayOfMonth(dates[0])}.`;
  return `${course}, ${dates.length} clases, la más antigua del ${dayOfMonth(dates[0])}.`;
};
export const singleAgreementsLine = (name, date) => `${name}, clase suelta del ${dayOfMonth(date)}.`;
export const seeAgreements = (n) => (n === 1 ? 'Ver acuerdo' : 'Ver acuerdos');
export const duplicatesTitle = (n) => (n === 1
  ? 'persona posiblemente duplicada' : 'personas posiblemente duplicadas');
export const duplicatesLine = (name, n) => (n === 1
  ? `${name}: mismo correo o teléfono que otra persona.`
  : `${name} y ${n - 1} más: mismo correo o teléfono que otra persona.`);
export const SEE_PEOPLE = 'Ver personas';

// El salón
export const SALON = 'El salón, próximos 7 días';
export const SALON_LEAD = 'Horas libres entre las 08:00 y las 22:30.';
export const OPEN_CALENDAR = 'Abrir calendario';
export const SALON_CAPTION = 'Horas libres del salón en los próximos 7 días';
export const NO_ROOM = 'No hay salas registradas.';
export const DAY_HEADER = 'Día';
export const TAKEN_HEADER = 'Ocupado';
export const FREE_HEADER = 'Libre para alquilar';
export const HOURS_HEADER = 'Horas libres';
export const TODAY = 'Hoy';
export const holidayNote = (name) => `Feriado: ${name}`;
export const dayTitle = (date) => `${capital(DAYS[weekdayOf(date)])} ${dayNumber(date)}`;
export const classesText = (n) => (n ? count(n, 'clase', 'clases') : 'Sin clases');
export const rentalsText = (n) => (n ? count(n, 'alquiler', 'alquileres') : 'Sin alquileres');
export const freeHours = (minutes) => duration(minutes) || 'Sin horas libres';

// El mes
export const MONTH = 'El mes';
export const MONTHS_LEGEND = 'Mes';
export const upToToday = (today) => `Hasta hoy, ${DAYS[weekdayOf(today)]} ${dayOfMonth(today)}.`;
export const wholeMonth = (from, to) => `Del ${dayNumber(from)} al ${dayOfMonth(to)}.`;

export const ACADEMY = 'Academia';
export const SEE_TEACHER_PAYMENTS = 'Ver pagos a profesores';
export const COLLECTED_FROM_STUDENTS = 'Cobrado a alumnos';
export const REFUNDED = 'Devuelto a alumnos';
export const PAID_TO_TEACHERS = 'Pagado a profesores';
export const paymentsCount = (n) => count(n, 'pago', 'pagos');
export const refundsCount = (n) => count(n, 'devolución', 'devoluciones');
export const teachersCount = (n) => count(n, 'profesor', 'profesores');
export const agreedNote = ({
  makeups, compensations, discounts, discountCents,
}) => {
  const parts = [
    makeups && count(makeups, 'recuperación', 'recuperaciones'),
    compensations && count(compensations, 'compensación con clases sin costo', 'compensaciones con clases sin costo'),
    discounts && `${count(discounts, 'descuento', 'descuentos')} de ${money(discountCents)}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  const one = makeups + compensations + discounts === 1;
  return `También ${one ? 'se acordó' : 'se acordaron'} ${joined(parts)}.`;
};

export const RENTALS = 'Alquileres';
export const SEE_RENTALS = 'Ver alquileres';
export const MONTH_RENT = 'Alquileres del mes';
export const COLLECTED = 'Cobrado';
export const OWED = 'Falta cobrar';
export const WITHOUT_REFUNDS = 'Sin contar lo devuelto';
export const REFUNDED_TO_RENTERS = 'Devuelto a arrendatarios';
export const datesCount = (n) => count(n, 'fecha', 'fechas');
export const rentersCount = (n) => count(n, 'arrendatario', 'arrendatarios');

export const ATTENDANCE = 'Asistencia por curso';
export const ATTENDANCE_LEAD = 'De menor a mayor. Solo clases ya terminadas.';
export const attendanceCaption = (month) => `Asistencia por curso en ${monthName(month)}`;
export const NO_CLASSES = 'No hubo clases de cursos en el mes.';
export const withoutStudents = (n) => `${count(n, 'curso tuvo', 'cursos tuvieron')} clases sin ningún inscrito.`;
export const COURSE_HEADER = 'Curso';
export const CLASSES_HEADER = 'Clases';
export const ABSENCES_HEADER = 'Faltas';
export const ATTENDANCE_HEADER = 'Asistencia';

export const ABSENT = 'Alumnos con 3 faltas o más';
export const ABSENT_LEAD = 'Pueden no renovar: conviene escribirles.';
export const NOBODY_ABSENT = 'Nadie llegó a 3 faltas en el mes.';
export const missedLine = (absences, classes) => `Faltó a ${absences} de ${classes} clases`;
export const OPEN = 'Abrir';
export const openAttendance = (name) => `Abrir la asistencia de ${name}`;
export const coursesLine = joined;

export const SINGLES = 'Clases sueltas por género';
export const SINGLES_LEAD = 'Quién se inscribió y quién vino.';
export const singlesCaption = (month) => `Clases sueltas por género en ${monthName(month)}`;
export const NO_SINGLES = 'No hubo clases sueltas en el mes.';
export const GENRE_HEADER = 'Género';
export const SIGNED_HEADER = 'Inscritos';
export const CAME_HEADER = 'Vinieron';
