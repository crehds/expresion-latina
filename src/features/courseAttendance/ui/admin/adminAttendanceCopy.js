/**
 * The words of the admin's attendance-by-course screens (odd/tasks/business-model-d4-attendance
 * S2, S3, S5, S9), as the approved mockups write them. The words the member's and the teacher's
 * screens share live in `../courseAttendanceCopy.js`.
 */
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { dayLabel } from '../../../attendance/ui/attendanceCopy';
import { WEEKDAYS, classDateText, monthName } from '../../../subscriptions/ui/person/personCopy';
import { weekdayOf } from '../../../../shared/limaCalendar';

export const COURSE_CLASSES_INTRO = 'Abre una clase para ver su lista y marcar las faltas.';
export const ENDING_TITLE = 'Por terminar su plan';
export const ENDING_NOTE = 'Su plan termina en esta clase o en la siguiente. Avísales para que renueven.';
export const NOBODY_ENDING = 'Nadie está por terminar su plan.';
export const ENDING_ERROR = 'No pudimos saber quién está por terminar su plan.';
export const COPY_ENDING_LABEL = 'Copiar nombres de quienes terminan su plan';
export const TODAY = 'hoy';

const lower = (text) => text.toLowerCase();
const dayName = (iso) => lower(WEEKDAYS[weekdayOf(iso)]);
const dayNumber = (iso) => Number(iso.slice(8));

/** "Clases de la semana, del lunes 7 al domingo 13 de diciembre. Abre una clase…". */
export function weekLine(from, to) {
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  const start = `${dayName(from)} ${dayNumber(from)}${sameMonth ? '' : ` de ${monthName(from)}`}`;
  return `Clases de la semana, del ${start} al ${dayName(to)} ${dayNumber(to)} de ${monthName(to)}. ${COURSE_CLASSES_INTRO}`;
}

/** "Martes 8 y miércoles 9 de diciembre: feriado, no hay clases." */
export function holidayNote(days) {
  const sameMonth = days.every((d) => d.slice(0, 7) === days[0].slice(0, 7));
  const parts = days.map((d) => `${dayName(d)} ${dayNumber(d)}${sameMonth ? '' : ` de ${monthName(d)}`}`);
  const joined = parts.length < 2 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
  const text = `${joined}${sameMonth ? ` de ${monthName(days[0])}` : ''}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}: feriado, no hay clases.`;
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** The phone's summary bar: "4 clases · 1 falta marcada · 2 clases aún no ocurren". */
export const summaryLine = (classes, absences, upcoming) => [
  plural(classes, 'clase', 'clases'),
  plural(absences, 'falta marcada', 'faltas marcadas'),
  `${plural(upcoming, 'clase', 'clases')} aún no ${upcoming === 1 ? 'ocurre' : 'ocurren'}`,
].join(' · ');
/** The summary of a day row: "3 clases · 1 falta marcada", or "2 clases · aún no ocurren". */
export const daySummary = (classes, absences, upcoming) => (upcoming === classes
  ? `${plural(classes, 'clase', 'clases')} · aún no ${classes === 1 ? 'ocurre' : 'ocurren'}`
  : `${plural(classes, 'clase', 'clases')} · ${plural(absences, 'falta marcada', 'faltas marcadas')}`);
export const CHANGED_SHEET = 'Clases que cambiaron: a quién avisar';
export const noAttendanceYet = (name, count) => (count === 1
  ? `${name}: 1 clase inscrita, sin asistencias todavía.`
  : `${name}: ${count} clases inscritas, sin asistencias todavía.`);
export const COURSE_CLASSES_ERROR = 'No pudimos cargar las clases de los cursos.';
export const WEEK_CLASSES = 'Clases de la semana';
export const MARKED_ABSENCES = 'Faltas marcadas';
export const UPCOMING_CLASSES = 'Clases que aún no ocurren';
export const ENROLLED = 'Inscritos';
export const MAKING_UP_HERE = 'Recuperan aquí';
export const NOT_YET = 'Aún no';
export const HAPPENED = 'Ya ocurrió';
export const NOT_YET_HAPPENED = 'Aún no ocurre';
export const OPEN_LIST = 'Abrir lista';
export const openListLabel = (name, range) => `Abrir la lista de ${name}, ${range}`;
export const BACK_TO_WEEK = 'Asistencia de la semana';

export const LOADING_CLASS = 'Cargando la lista…';
export const CLASS_ERROR = 'No pudimos cargar la lista de la clase. Inténtalo de nuevo.';
export const CLASS_NOT_FOUND = 'No encontramos esta clase.';
export const ENROLLED_TITLE = 'Inscritos';
export const MAKEUPS_TITLE = 'Recuperan en esta clase';
export const NOBODY_ENROLLED = 'Nadie está inscrito en esta clase.';
export const NOBODY_MAKING_UP = 'Nadie recupera una clase aquí.';
export const ASSUMED_ATTENDED = 'Quien no tiene falta cuenta como asistió.';
export const MARK_AT_END = 'Las faltas se marcan cuando termine la clase. Quien no tenga falta cuenta como asistió.';
export const ABSENT_BUTTON = 'Faltó';
export const MAKING_UP = 'Recupera';
export const STATE_ENROLLED = 'Inscrito';
export const STATE_ATTENDED = 'Asistió';
export const STATE_ABSENT = 'Faltó';
export const UNMARKED = 'Faltas aún sin marcar';

// A moved class (odd/tasks/class-postponements S2-S4, S7; mockup Asistencia-Clase `postergada`).
export const POSTPONEMENT_BUTTON = 'Por la postergación';
export const STATE_POSTPONEMENT_MISS = 'No vino por la postergación';
export const PENDING_AGREEMENT = 'Por registrar acuerdo';
export const REGISTER_AGREEMENTS = 'Registrar acuerdos';
export const ASSUMED_ATTENDED_POSTPONED = 'Quien no tiene «Faltó» ni «Por la postergación» cuenta como asistió.';
/** "Postergada del miércoles 16" (day from `shortDay`). */
export const postponedFrom = (day) => `Postergada del ${day}`;
/** "Postergada del miércoles 16.", under a moved class of the week. */
export const postponedFromNote = (day) => `${postponedFrom(day)}.`;
export const postponementMisses = (count) => `${count} no vino por la postergación`;
export const postponementLabel = (name) => `Marcar que ${name} no vino por la postergación`;
export const postponedNote = (day) => `Es la clase del ${day}, postergada: para todos cuenta como una clase de su plan. Si alguien no vino por el cambio, márcalo «Por la postergación»: no es una falta y, si recupera, no cuenta para sus 2 recuperaciones.`;
export const agreementsLink = (courseId, date, startsAt) => `/admin/courses/${courseId}?acuerdos=${date}T${startsAt}`;

export const people = (count) => (count === 1 ? '1 persona' : `${count} personas`);
export const absencesMarked = (count) => (count === 1 ? '1 falta marcada' : `${count} faltas marcadas`);
export const markLabel = (name) => `Marcar falta de ${name}`;
export const dateLine = (isoDate, range) => `${dayLabel(isoDate)} de ${isoDate.slice(0, 4)} · ${range}`;
export const notYetNote = (day, endsAt) => `Esta clase aún no ocurre. Podrás marcar las faltas cuando termine, el ${day} a las ${endsAt}.`;
export const makeupOn = (day) => `recupera el ${day}`;
export const planLine = ({ planKind, planClassCount }) => {
  if (planKind === 'partial') return `Parcial · ${planClassCount} clases`;
  return planKind === 'full' ? 'Completo' : '';
};

/** "Parcial · 4 clases · termina el miércoles 23 de diciembre", or "… · termina en esta clase". */
export const endingLine = (row, lastDate, isLast) => {
  const day = classDateText(lastDate);
  return `${planLine(row)} · ${isLast ? 'termina en esta clase' : `termina el ${day.charAt(0).toLowerCase()}${day.slice(1)}`}`;
};

const MARK_MESSAGE = new Map([
  [RESULT_CODES.IN_USE, 'Esa falta ya tiene una recuperación. Quita primero la recuperación en la ficha de la persona.'],
  [RESULT_CODES.FORBIDDEN, 'Solo el administrador puede marcar faltas.'],
  [RESULT_CODES.INVALID, 'No se puede marcar esa falta: la clase no terminó o ya no es de este plan.'],
  [RESULT_CODES.NOT_FOUND, 'Ya no encontramos esa inscripción. Recarga la lista.'],
]);
export const markMessage = (code) => MARK_MESSAGE.get(code) ?? 'No pudimos guardar el cambio. Inténtalo de nuevo.';

const POSTPONEMENT_MESSAGE = new Map([
  [RESULT_CODES.IN_USE, 'Esa marca ya tiene un acuerdo. Quita primero el acuerdo en la página del curso.'],
  [RESULT_CODES.FORBIDDEN, 'Solo el administrador puede marcar a quien no vino por la postergación.'],
  [RESULT_CODES.INVALID, 'No se puede marcar: la clase postergada no terminó, la persona ya tiene falta o ya no es de este plan.'],
  [RESULT_CODES.NOT_FOUND, 'Ya no encontramos esa inscripción. Recarga la lista.'],
]);
export const postponementMessage = (code) => POSTPONEMENT_MESSAGE.get(code) ?? 'No pudimos guardar el cambio. Inténtalo de nuevo.';

export const ATTENDANCE_TAB = 'Asistencia';
export const NO_PLANS = 'No tiene planes de cursos confirmados.';
export const PLAN_TABLE = 'Clases de la suscripción';
export const ATTENDANCE_ERROR = 'No pudimos cargar la asistencia. Inténtalo de nuevo.';
export const LOADING_ATTENDANCE = 'Cargando la asistencia…';
export const COLUMN_CLASS = 'Clase';
export const COLUMN_SCHEDULE = 'Horario';
export const COLUMN_STATE = 'Estado';
export const REMOVE_MAKEUP = 'Quitar recuperación';
export const removeMakeupLabel = (missed) => `Quitar recuperación del ${missed}`;
export const REMOVE_QUESTION = '¿Quitar esta recuperación? La falta volverá a quedar sin recuperar.';
export const CONFIRM_REMOVE = 'Sí, quitar';
export const KEEP_MAKEUP = 'Conservar';
export const NO_UNRECOVERED = 'No tiene faltas por recuperar.';
export const NO_MAKEUPS_LEFT = 'Sin recuperaciones disponibles.';
export const FULL_PLAN_NOTE = 'El plan completo no recupera clases, porque el ciclo termina con el mes.';
export const REGISTER_MAKEUP = 'Registrar recuperación';
/** "lunes 7", the way the mockup names a missed class. */
export const shortDay = (iso) => `${dayName(iso)} ${dayNumber(iso)}`;
export const absenceLine = (day, recoveredDay) => (recoveredDay
  ? `Falta del ${day} recuperada el ${recoveredDay}.` : `Falta del ${day} sin recuperar.`);
export const recoverUntil = (endsOn) => `Se puede recuperar hasta el ${Number(endsOn.slice(8))} de ${monthName(endsOn)}.`;
export const limitLine = (month, day) => `Ya usó las 2 recuperaciones de ${month}. La falta del ${day} no se puede recuperar.`;
export const planHeading = (planText, cycleLabel) => `${planText} · Ciclo de ${cycleLabel.toLowerCase()}`;

const MAKEUP_MESSAGE = new Map([
  [RESULT_CODES.DUPLICATE, 'Esa clase ya tiene una recuperación de esta persona.'],
  [RESULT_CODES.FORBIDDEN, 'Solo el administrador puede registrar recuperaciones.'],
  [RESULT_CODES.NOT_FOUND, 'Ya no encontramos la falta o el plan. Recarga la ficha.'],
  [RESULT_CODES.INVALID, 'No se pudo registrar: revisa la falta y la fecha elegidas.'],
]);
export const makeupRefusal = (code) => MAKEUP_MESSAGE.get(code) ?? 'No pudimos guardar. Inténtalo de nuevo.';

export const MAKEUP_TITLE = 'Registrar recuperación';
export const MISSED_SECTION = 'Clase que faltó';
export const MISSED_LABEL = 'Falta del plan';
export const MISSED_HINT = 'Solo aparecen las faltas que todavía no se recuperaron.';
export const CHOOSE = 'Elige…';
export const DATE_SECTION = 'Fecha de la recuperación';
export const CANCEL = 'Cancelar';
export const makeupSubject = (person, course) => `${person} · ${course}`;
export const makeupDateHint = (course) => `Otras clases de ${course} dentro del mes que no son de este plan. Los feriados no aparecen.`;
export const usageHeadline = (month, used, limit) => `Recuperaciones de ${month}: ${used} de ${limit} usadas`;
export const usageRemaining = (remaining) => (remaining === 1
  ? 'Queda 1. Solo los planes parciales recuperan, hasta 2 clases dentro del mes.'
  : `Quedan ${remaining}. Solo los planes parciales recuperan, hasta 2 clases dentro del mes.`);
export const makeupPreview = (missed, makeup, after, limit) => `La falta del ${missed} quedará recuperada el ${makeup} y aparecerá en la lista de esa clase. Después serán ${after} de ${limit} usadas.`;
export const MAKEUP_ERRORS = {
  'missed-required': 'Elige la clase que faltó.',
  'date-required': 'Elige la fecha de la recuperación.',
  'date-not-offered': 'Esa fecha no está entre las clases que se ofrecen.',
};
export const limitReached = (person, month, limit) => ({
  title: `${person} ya usó las ${limit} recuperaciones de ${month}.`,
  detail: `Recuperaciones de ${month}: ${limit} de ${limit} usadas. No queda ninguna.`,
});
export const noClassesLeft = (course) => `No quedan clases de ${course} este mes que no sean de este plan. La recuperación tiene que ser dentro del mes.`;
