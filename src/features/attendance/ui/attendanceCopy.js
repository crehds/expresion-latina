/**
 * The Spanish copy of the attendance controls on the public schedule, for a
 * signed-in member.
 *
 * Every message is fixed text. A failed call shows the message of its result code
 * and nothing the backend said, so no raw error and no member data can reach the
 * screen. Dates go through `formatDateOnlyOrNull`, which writes a calendar day as
 * the same day in every time zone and never throws: a date that is no calendar
 * day gets a neutral line instead of taking the page down.
 */
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { isIsoDate } from '../../../shared/limaCalendar';

// The names of the toggle of a class (its aria-label): the action it performs.
export const CONFIRM_ATTENDANCE = 'Confirmar asistencia';
export const CANCEL_ATTENDANCE = 'Cancelar asistencia';
// The caption next to the toggle of a class the member has confirmed.
export const CONFIRMED = 'Vas a esta clase';

// The legend above the schedule: "Toca (check) para confirmar tu asistencia y (X)
// para cancelarla." The two icons are drawn between these words, as real elements,
// and each has a name for a screen reader.
export const LEGEND_TOUCH = 'Toca';
export const LEGEND_CONFIRM_WORDS = 'para confirmar tu asistencia y';
export const LEGEND_CANCEL_WORDS = 'para cancelarla.';
// The legend of a member who can no longer confirm, but still cancel a class confirmed before.
export const LEGEND_CANCEL_ONLY_WORDS = 'para cancelar tu asistencia.';
export const LEGEND_CHECK_NAME = 'el check';
export const LEGEND_CROSS_NAME = 'la equis';

// A member who is active today but whose periods stop before this class, when the
// day they stop cannot be written.
export const NOT_COVERED = 'Tu membresía no cubre esta clase.';
export const WHATSAPP_LINK_TEXT = 'Escríbenos por WhatsApp';

export const ALREADY_STARTED = 'Esta clase ya empezó.';

/** Which class the control is about, or null when its date cannot be written. */
export function classDateText(isoDate) {
  const date = formatDateOnlyOrNull(isoDate);
  return date === null ? null : `Próxima clase: ${date}`;
}

/** For a class after the end of the membership: the last day it covers. */
export function expiresText(isoDate) {
  const date = formatDateOnlyOrNull(isoDate);
  return date === null ? NOT_COVERED : `Tu membresía vence el ${date}.`;
}

const DEFAULT_ERROR = 'No pudimos actualizar tu asistencia. Inténtalo de nuevo.';

// A Map, so that an inherited name such as "constructor" is never a code.
const ERRORS = new Map([
  [RESULT_CODES.STARTED, ALREADY_STARTED],
  [
    RESULT_CODES.FORBIDDEN,
    'No pudimos confirmar tu asistencia. Revisa que tu membresía cubra esa fecha.',
  ],
  [RESULT_CODES.NETWORK, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
]);

/** The message for the code of a failed action; a code without its own gets the generic one. */
export const attendanceErrorMessage = (code) => ERRORS.get(code) ?? DEFAULT_ERROR;

// The administrator's attendee list (Spec: Admin-Only Attendee Visibility).
export const ADMIN_ATTENDANCE_TITLE = 'Asistencia';
export const LOADING_ATTENDEES = 'Cargando las confirmaciones…';
export const NO_ATTENDEES = 'Nadie ha confirmado todavía.';
// Fixed for every failed read: the list shows the code of nothing and the text of
// no error, so no member data can reach the screen through it.
export const ADMIN_READ_ERROR = 'No pudimos cargar las confirmaciones de asistencia.';
// The schedule could not be compared with the confirmations, so the list is shown
// without telling which of them stopped matching.
export const SCHEDULE_COMPARE_ERROR = 'No pudimos comparar las confirmaciones con el horario actual.';
// The section of the confirmations whose class is no longer in the schedule, said as
// what the administrator does with it (owner, odd/tasks/admin-polish S14).
export const MISMATCH_TITLE = 'Clases que cambiaron: a quién avisar';
export const MISMATCH_INTRO = 'Confirmaciones de clases que ya no están en el horario porque se '
  + 'cancelaron o se movieron. Comunícate con estos miembros para llegar a un acuerdo.';
export const NOT_IN_SCHEDULE_PLURAL = 'Ya no están en el horario';
export const COPY_NAMES = 'Copiar nombres';
export const NAMES_COPIED = 'Nombres copiados';
export const COPY_FAILED = 'No pudimos copiar los nombres. Selecciónalos en la lista.';
// A member whose profile did not come with the confirmation, or has no name.
export const UNNAMED_MEMBER = 'Miembro sin nombre';
export const DATE_UNAVAILABLE = 'Fecha no disponible';

/** How many people confirmed a class. */
export const attendeeCount = (count) => (count === 1 ? '1 persona' : `${count} personas`);

// How the administrator folds the week (owner, L6): "Agrupar por: Día · Género · Profesor".
export const GROUP_BY_LEGEND = 'Agrupar por';
export const GROUP_BY_OPTIONS = Object.freeze([
  { value: 'day', label: 'Día' },
  { value: 'genre', label: 'Género' },
  { value: 'teacher', label: 'Profesor' },
]);
// What the tiles of the overview and the strip of the focused view are, by grouping.
export const GROUP_NAMES = Object.freeze({ day: 'Días', genre: 'Géneros', teacher: 'Profesores' });
// The link from the focused view back to the overview (owner, S11: "‹ Semana").
export const BACK_TO_WEEK = 'Semana';
export const DAY_STEPS = Object.freeze({ previous: 'Día anterior', next: 'Día siguiente' });
// The list of the classes of a focused day, genre or teacher, each one a choice.
export const CLASSES_LABEL = 'Clases';
export const SEARCH_LABEL = 'Buscar miembro o clase';
export const NO_SEARCH_MATCH = 'Ninguna clase ni miembro coincide con tu búsqueda.';
// The group of the classes the schedule names no teacher for.
export const NO_TEACHER = 'Sin profesor asignado';
// The three counters above the list, always of the whole week.
export const CONFIRMED_THIS_WEEK = 'Confirmados de la semana';
export const FULLEST_CLASS = 'La clase más llena';
export const NO_FULLEST_CLASS = 'Ninguna todavía';
export const EMPTY_CLASSES = 'Clases sin nadie';

const classCount = (count) => (count === 1 ? '1 clase' : `${count} clases`);

// "lunes, 26 de octubre": the year is already in each class line.
const DAY_FORMAT = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
});

/** The day a stored class falls on, or a neutral line when it is no calendar day. */
export const dayLabel = (isoDate) => (
  isIsoDate(isoDate) ? DAY_FORMAT.format(new Date(`${isoDate}T00:00:00Z`)) : DATE_UNAVAILABLE
);

/** The numbers of a tile of the overview: how many classes and how many people. */
export const groupNumbers = (classes, people) => `${classCount(classes)} · ${attendeeCount(people)}`;

/** How many classes a search in the overview kept. */
export const matchCount = (count) => (count === 1
  ? '1 clase coincide con tu búsqueda.'
  : `${count} clases coinciden con tu búsqueda.`);

/** The amber summary of the section: "Ya no están en el horario · 3 clases · 6 personas". */
export const changedSummary = (classes, people) => `${NOT_IN_SCHEDULE_PLURAL} · ${groupNumbers(classes, people)}`;

/** The name of the button that copies the names of a class that changed. */
export const copyNamesLabel = ({ genreName, classDate, startTime }) => (
  `${COPY_NAMES} de ${genreName}, ${dayLabel(classDate)}, ${startTime}`
);

/** The fullest class of the week, for its counter. */
export const fullestClassLine = ({ genreName, classDate, startTime }, count) => (
  `${genreName} · ${dayLabel(classDate)}, ${startTime} · ${attendeeCount(count)}`
);

/** When a class starts and ends: "18:00 a 19:00". */
export const timeRange = ({ startTime, endTime }) => `${startTime} a ${endTime}`;

/**
 * Where and when a stored class was: the date, the times and the room, as they
 * were written when the member confirmed. A date that is no calendar day gets a
 * neutral line instead of taking the list down.
 */
export const occurrenceLine = (info) => (
  `${formatDateOnlyOrNull(info.classDate) ?? DATE_UNAVAILABLE} · ${timeRange(info)} · ${info.roomLabel}`
);

// The notice above the schedule when the member's attendance could not be read.
export const READ_ERROR = 'No pudimos cargar tu asistencia.';
export const RETRY = 'Reintentar';
