/**
 * Spanish copy and small text helpers of the courses admin screen. A failed
 * call shows the fixed message of its result code, never what the backend said.
 */
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { METHOD_LABEL, formatSoles } from '../../subscriptions/ui/subscriptionsCopy';

export const TITLE = 'Cursos';
export const NO_COURSES = 'Todavía no hay cursos.';
export const NO_TEACHER = 'Sin profesor';
export const NO_SCHEDULE = 'Sin horario';
export const NEW_COURSE = 'Nuevo curso';
export const EDIT_COURSE = 'Editar';
export const DELETE_COURSE = 'Eliminar';
export const CONFIRM_DELETE = 'Sí, eliminar';
export const TITLE_DETAIL = 'Curso';
export const BACK_TO_COURSES = 'Volver a cursos';
export const NOT_FOUND_COURSE = 'No encontramos este curso.';
export const DATA_TITLE = 'Datos';
export const COURSE_START = 'Inicio del curso';
export const COURSE_START_HINT = 'Lo fija el primer ciclo: para cambiarlo, edita ese ciclo.';
export const SUMMARY_TITLE = 'Resumen';
export const DELETE_THIS_COURSE = 'Eliminar curso';
export const CALENDAR_LABEL = 'Calendario semanal de cursos';
export const TABLE_TITLE = 'Todos los cursos';
export const COLUMN_COURSE = 'Curso';
export const COLUMN_SLOTS = 'Horario';
export const COLUMN_DATES = 'Fechas';
export const COLUMN_PRICE = 'Mensualidad';
export const CANCEL = 'Cancelar';
export const SAVE = 'Guardar';
export const SAVE_CHANGES = 'Guardar cambios';
export const SAVED = 'Cambios guardados.';
export const CREATE_AND_OPEN = 'Crear y abrir';
export const SAVING = 'Guardando…';
export const LOADING = 'Cargando…';
export const LOAD_ERROR = 'No pudimos cargar los cursos. Inténtalo de nuevo.';
export const DELETE_QUESTION = 'Se eliminarán también sus horarios y sus ciclos. ¿Eliminar este curso?';

export const FIELD_GENRE = 'Género';
export const FIELD_TEACHER = 'Profesor';
export const FIELD_ROOM = 'Sala';
export const FIELD_LEVEL = 'Nivel (opcional)';
export const FIELD_NOTE = 'Nota (opcional)';
export const FIELD_PRICE = 'Mensualidad en soles (opcional)';
export const FIELD_COURSE_PRICE = 'Precio del curso completo en soles (opcional)';
export const FIELD_ENDS_ON = 'Fin del curso (opcional)';
export const SLOT_DAYS = 'Días';
export const SLOT_STARTS = 'Desde';
export const SLOT_ENDS = 'Hasta';
export const ADD_RANGE = 'Agregar rango';
export const REMOVE_RANGE = 'Quitar rango';
export const CHOOSE = 'Elegir…';

export const ERRORS = {
  genre: 'Elige un género.',
  room: 'Elige una sala.',
  startsOn: 'Indica una fecha de inicio válida.',
  endsOn: 'El fin no puede ser antes del inicio.',
  level: 'El nivel admite hasta 60 caracteres.',
  note: 'La nota admite hasta 200 caracteres.',
  price: 'La mensualidad no puede ser negativa.',
  coursePrice: 'El precio del curso no puede ser negativo.',
  slots: 'Agrega al menos un rango de horario.',
};

export const SLOT_PROBLEMS = {
  'no-weekday': 'Elige al menos un día.',
  'bad-range': 'La hora de fin va después de la de inicio.',
  duplicate: 'Este día y hora de inicio ya están en otro rango.',
};

export const CLASH_WARNING = 'Se cruza con otro curso en la misma sala:';
export const clashText = (name, dayName, startsAt, endsAt) => `${name}, ${dayName} ${startsAt}-${endsAt}`;

export const CYCLES_TITLE = 'Ciclos';
export const CYCLE_MONTH = 'Mes';
export const CYCLE_MONTHS = 'Meses del ciclo';
export const CYCLE_CLASSES = 'Clases';
export const CYCLE_HOLIDAYS = 'Feriados';
export const NEW_CYCLE = 'Nuevo ciclo';
export const EDIT_CYCLE = 'Editar ciclo';
export const CONFIRM_DELETE_CYCLE = '¿Eliminar este ciclo?';
export const NO_HOLIDAYS = '—';
export const CURRENT_CYCLE = 'Ciclo vigente';
export const NO_CURRENT_CYCLE = 'Este curso no tiene un ciclo vigente.';
export const NEXT_CLASS = 'Próxima clase';
export const NO_NEXT_CLASS = 'No hay una próxima clase.';
export const NO_CYCLES = 'Este curso todavía no tiene ciclos.';
export const ADD_CYCLE = 'Agregar ciclo';
export const CYCLE_STARTS = 'Inicio del ciclo';
export const CYCLE_ENDS = 'Fin del ciclo (opcional)';
export const MUST_CLOSE_CYCLE = 'Ponle un fin al ciclo abierto antes de agregar otro.';
export const CYCLE_OVERLAP = 'Ese horario se cruza con otro ciclo de este curso o con un alquiler de la sala.';
export const HOLIDAYS_IN_CYCLE = 'Feriados en el ciclo:';
export const HOLIDAYS_IN_MONTH = 'Feriados del mes:';
export const classCount = (count) => (count === 1 ? '1 clase' : `${count} clases`);

const CODE_MESSAGES = new Map([
  [RESULT_CODES.NETWORK, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
  [RESULT_CODES.FORBIDDEN, 'No tienes permiso para esta acción o tu sesión venció. Vuelve a ingresar.'],
  [RESULT_CODES.NOT_FOUND, 'No encontramos ese registro. Puede que otra persona lo haya cambiado o que tu sesión haya vencido. Recarga la página.'],
  [RESULT_CODES.OVERLAP, CYCLE_OVERLAP],
  [RESULT_CODES.INVALID, 'Revisa los datos: alguno no es válido.'],
  [RESULT_CODES.IN_USE, 'No se puede quitar porque está en uso.'],
  [RESULT_CODES.DUPLICATE, 'Ya existe un registro igual. Recarga la página.'],
]);

export const errorMessage = (code) => CODE_MESSAGES.get(code) ?? 'No pudimos guardar los cambios. Inténtalo de nuevo.';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Why a cycle or a course is locked (odd/tasks/business-model-d3-people S9), from the counts the
 * database refusal carries: `{confirmed, pending}` (a cycle), `{subscriptions}` or `{packages}`
 * (a course). A cycle cannot be edited or deleted; a course cannot be deleted.
 */
export function lockText(detail) {
  if (detail.confirmed > 0) {
    return `Tiene ${plural(detail.confirmed, 'suscripción confirmada', 'suscripciones confirmadas')}: no se puede editar ni eliminar`;
  }
  if (detail.pending > 0) {
    return `Tiene ${plural(detail.pending, 'solicitud pendiente', 'solicitudes pendientes')}: no se puede editar ni eliminar`;
  }
  if (detail.subscriptions > 0) {
    return `Tiene ${plural(detail.subscriptions, 'suscripción', 'suscripciones')}: no se puede eliminar`;
  }
  return `Está en ${plural(detail.packages, 'paquete', 'paquetes')}: no se puede eliminar`;
}

/** The message of a failed write: the lock's reason when the refusal carries counts. */
export const failureMessage = (result) => (
  result.detail ? lockText(result.detail) : errorMessage(result.code)
);

/** "Del 1 de diciembre de 2026 al 31 de diciembre de 2026", or "Desde el …, sin fin" when open. */
export const cycleDates = (cycle) => (cycle.endsOn
  ? `Del ${formatDateOnlyOrNull(cycle.startsOn)} al ${formatDateOnlyOrNull(cycle.endsOn)}`
  : `Desde el ${formatDateOnlyOrNull(cycle.startsOn)}, sin fin`);

/** "8 de diciembre de 2026 (Inmaculada), 25 de diciembre de 2026 (Navidad)". */
export const holidaysText = (holidays) => holidays
  .map((h) => `${formatDateOnlyOrNull(h.day)} (${h.name})`).join(', ');

// Built at UTC midnight and written in UTC, as dateOnly does, so no zone moves the month.
const MONTH_FORMAT = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "Diciembre de 2026" for '2026-12'. */
export function monthLabel(month) {
  const [year, number] = month.split('-').map(Number);
  const text = MONTH_FORMAT.format(new Date(Date.UTC(year, number - 1, 1)));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// A no-break space, so a line never ends between "S/" and its amount.
export const formatPrice = (price) => (price === null || price === undefined ? 'Sin precio' : `S/\u00a0${Number(price).toFixed(2)}`);

const joinNames = (names) => (names.length < 2
  ? names.join('')
  : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`);

// Monday first, Sunday last, as the academy week reads.
const weekOrder = (weekday) => (weekday + 6) % 7;

/**
 * "Lun y Mié 19:00-20:30"; weekdays with different times are separated by "; ".
 * `days` carries `{ weekday, shortName }`; times are cut to HH:MM.
 */
export function summarizeSlots(slots, days) {
  const groups = new Map();
  [...slots].sort((a, b) => weekOrder(a.weekday) - weekOrder(b.weekday)).forEach((slot) => {
    const range = `${slot.startsAt.slice(0, 5)}-${slot.endsAt.slice(0, 5)}`;
    const name = days.find((day) => day.weekday === slot.weekday)?.shortName ?? '';
    groups.set(range, [...(groups.get(range) ?? []), name]);
  });
  return [...groups].map(([range, names]) => `${joinNames(names)} ${range}`).join('; ');
}

export { weekOrder };

export const GROUP_BY = 'Agrupar por';
// What the tiles of the overview and the strip of the focused view are, by grouping.
export const GROUP_NAMES = { genre: 'Géneros', teacher: 'Profesores', day: 'Días' };
export const DAY_STEPS = { previous: 'Día anterior', next: 'Día siguiente' };
export const GROUP_OPTIONS = [
  { value: 'genre', label: 'Género' },
  { value: 'teacher', label: 'Profesor' },
  { value: 'day', label: 'Día' },
];
export const STATUS_FILTER = 'Mostrar';
export const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'current', label: 'Vigentes' },
  { value: 'upcoming', label: 'Próximos' },
  { value: 'ended', label: 'Terminados' },
];
export const SEARCH_COURSES = 'Buscar cursos';
export const NO_MATCHES = 'No hay cursos que coincidan.';
export const SHOW_MORE = 'Mostrar más';
export const PAGE_SIZE = 20;

/** The numbers of a tile of the overview: "4 cursos · 3 vigentes". */
export const groupNumbers = (total, current) => `${total} ${
  total === 1 ? 'curso' : 'cursos'} · ${current} ${current === 1 ? 'vigente' : 'vigentes'}`;

export const CLASSES_TITLE = 'Próximas clases';
export const NO_CLASSES = 'No hay clases en las próximas 8 semanas.';
export const COLUMN_DATE = 'Fecha';
export const COLUMN_TIME = 'Hora';
export const COLUMN_STATE = 'Estado';
export const CANCELLED_CLASS = 'Anulada';
export const CANCEL_CLASS = 'Anular';
export const CANCEL_CLASS_FORM = 'Anular clase';
export const RESTORE_CLASS = 'Restaurar';
export const FIELD_REASON = 'Motivo';
export const CHOOSE_REASON = 'Elige un motivo';
export const FIELD_DETAIL = 'Detalle';
export const FIELD_DETAIL_OPTIONAL = 'Detalle (opcional)';
export const REASON_HINT = 'Solo lo ve la administración.';
export const REASON_REQUIRED = 'Elige un motivo.';
export const REASON_DETAIL_ERRORS = {
  required: 'Escribe el motivo en el detalle.',
  tooLong: 'El detalle admite hasta 500 caracteres.',
};
export const REASONS_LOAD_ERROR = 'No pudimos cargar los motivos.';
export const RETRY = 'Reintentar';
export const REASON_GROUPS = [
  ['teacher', 'Profesor'], ['academy', 'Academia'], ['external', 'Externa'], ['other', 'Otro'],
];
export const RESPONSIBLE = {
  teacher: 'Responsable: el profesor',
  academy: 'Responsable: la academia',
  external: 'Responsable: una causa externa',
};

const REASON_PREFIX = {
  teacher: 'Motivo del profesor', academy: 'Motivo de la academia', external: 'Motivo externo',
};
const sentence = (text) => (/[.!?…]$/.test(text) ? text : `${text}.`);
/** A stored reason as it is read; null when there is nothing to say. */
export const reasonLine = (reason) => {
  if (!reason) return null;
  const { party, label, detail } = reason;
  const prefix = REASON_PREFIX[party];
  const parts = prefix
    ? [`${prefix}: ${label.charAt(0).toLowerCase()}${label.slice(1)}`, detail]
    : [detail && `Motivo: ${detail}`];
  return parts.filter(Boolean).map(sentence).join(' ') || null;
};
export const RESTORE_OVERLAP = 'Un alquiler ocupa ese horario: no se puede restaurar la clase.';
export const classLabel = (date, time) => `${formatDateOnlyOrNull(date)}, ${time}`;
export const CLASSES_LOAD_ERROR = 'No pudimos cargar las clases anuladas. Inténtalo de nuevo.';

// Teacher replacements (odd/tasks/teacher-replacements S3 S4).
export const REPLACE_CLASS = 'Reemplazo';
export const REPLACE_TITLE = 'Reemplazo de profesor';
export const REPLACED_CLASS = 'Reemplazo';
export const FIELD_REPLACEMENT = 'La dicta';
export const REPLACEMENT_REQUIRED = 'Elige quién dicta la clase.';
export const SAVE_REPLACEMENT = 'Guardar reemplazo';
export const REMOVE_REPLACEMENT = 'Quitar reemplazo';
export const REPLACEMENTS_LOAD_ERROR = 'No pudimos cargar los reemplazos. Inténtalo de nuevo.';
export const titularLine = (name) => `Titular: ${name}`;
export const givenBy = (name) => `La dicta ${name}`;
export const dropsReplacement = (name) => `La dicta ${name} en reemplazo: al anularla se quita el reemplazo.`;
/** What the public schedule adds to a replaced class. */
export const replacementNote = (name) => `Esta clase la dicta ${name} en reemplazo.`;
export const scheduleLine = (titular, name) => (titular
  ? `En el horario sigue ${titular}, con la nota «${replacementNote(name)}»`
  : `En el horario, la clase lleva la nota «${replacementNote(name)}»`);

// Cancellation agreements (odd/tasks/cancellation-agreements S5 S6).
export const RESTORE_IN_USE = 'Esta clase tiene acuerdos registrados: quítalos antes de restaurarla.';
export const COMPENSATION_IN_USE = 'Esta compensación ya tiene faltas, recuperaciones o acuerdos registrados: quítalos antes de cambiar o quitar este acuerdo.';
export const AGREEMENTS = 'Acuerdos';
export const AGREEMENT_CHOOSE = 'Elige…';
export const REGISTER_AGREEMENT = 'Registrar acuerdo';
export const SAVE_AGREEMENT = 'Guardar acuerdo';
export const CHANGE_AGREEMENT = 'Cambiar';
export const REMOVE_AGREEMENT = 'Quitar acuerdo';
export const CONFIRM_REMOVE_AGREEMENT = 'Quitar';
export const SEE_AGREEMENTS = 'Ver acuerdos';
export const AFFECTS_TITLE = 'A quiénes afecta';
export const AFFECTS_SHIFTED = 'Se les corre una clase, sin que hagas nada';
export const AFFECTS_PENDING = 'Necesitan un acuerdo';
export const AFFECTS_NOTE = 'Después de anularla, registra en «Acuerdos» lo que converses con cada uno.';
export const FULL_MONTH = 'Mes completo';
export const MAKEUP_BUTTON = 'Recupera en otro horario';
export const AGREEMENT_STATES = { pending: 'Por registrar', agreed: 'Acordado', shifted: 'Se corrió' };
export const AGREEMENT_KINDS = [
  {
    kind: 'makeup', label: MAKEUP_BUTTON, hint: 'Sin costo. No cuenta para el límite de 2 recuperaciones.',
  },
  { kind: 'compensation', label: 'Clases sin costo', hint: 'Una clase, una semana, un mes o un curso.' },
  { kind: 'discount', label: 'Descuento en el próximo pago', hint: 'Solo si renueva.' },
  { kind: 'refund', label: 'Devolución', hint: 'Le devuelves el monto equivalente.' },
];
export const AGREEMENT_KIND_TITLE = 'Qué acordaron';
export const AGREEMENT_HINTS = {
  makeup: 'Clases de este u otro curso en las próximas semanas.',
  compensation: 'Se crea una suscripción de compensación por S/ 0.00 en su ficha.',
  discount: 'Se descuenta cuando registres su próxima suscripción a este curso. Si no renueva, no se aplica.',
  refund: 'Aparece en sus pagos como devolución.',
};
export const AGREEMENT_FIELDS = {
  class: 'Clase',
  course: 'Curso',
  cycle: 'Ciclo',
  count: 'Clases',
  from: 'Desde',
  discount: 'Monto del descuento',
  refund: 'Monto devuelto',
  method: 'Medio',
  date: 'Fecha',
  note: 'Nota interna (opcional)',
};
export const AGREEMENT_ERRORS = {
  class: 'Elige una clase.',
  cycle: 'Elige un ciclo.',
  from: 'Elige desde qué clase.',
  amount: 'Indica un monto mayor que cero, con hasta 2 decimales.',
  date: 'Indica una fecha válida.',
  note: 'La nota puede tener hasta 500 caracteres.',
};
export const refundLimit = (paid) => (paid > 0
  ? `Puedes devolver hasta ${formatSoles(paid)}.`
  : 'No hay un pago registrado que devolver.');
export const WHOLE_CYCLE = 'Todo el ciclo';
export const AGREEMENTS_LOAD_ERROR = 'No pudimos cargar los acuerdos. Inténtalo de nuevo.';
export const REMOVE_AGREEMENT_QUESTION = (name) => `¿Quitar el acuerdo con ${name}?`;

const MONTH_DAY = / de \d{4}$/;
const WEEKDAY = new Intl.DateTimeFormat('es-PE', { weekday: 'long', timeZone: 'UTC' });
const upperFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1);
/** "15 de diciembre". */
export const dayMonth = (date) => formatDateOnlyOrNull(date)?.replace(MONTH_DAY, '') ?? '';
/** "jueves 17 de diciembre". */
export const weekdayDay = (date) => `${WEEKDAY.format(new Date(`${date}T00:00:00Z`))} ${dayMonth(date)}`;
/** "Lunes 14 de diciembre de 2026, 19:00". */
export const longClassLabel = (date, time) => `${upperFirst(WEEKDAY.format(new Date(`${date}T00:00:00Z`)))} ${classLabel(date, time)}`;
/** What was agreed, in one line; `makeup` when that kind has other words. */
export const agreementLine = (a, { makeup = 'Recupera en otro horario.' } = {}) => {
  if (a.kind === 'refund') {
    return `Devolución de ${formatSoles(a.amount)} por ${METHOD_LABEL[a.method].toLowerCase()}, el ${dayMonth(a.refundedOn)}.`;
  }
  if (a.kind === 'discount') return `Descuento de ${formatSoles(a.amount)} en su próximo pago.`;
  return a.kind === 'makeup' ? makeup : 'Clases sin costo.';
};
export const cancelledAgreementFor = (c) => `Por la clase anulada del ${longClassLabel(c.date, c.startsAt).toLowerCase()}.`;
/** "Recupera el jueves 24 de diciembre, 20:00, en Bachata · Intermedio." */
export const makeupLine = ({ date, startsAt, courseName }) => `Recupera el ${weekdayDay(date)}, ${startsAt}, en ${courseName}.`;
export const planLine = (plan) => (plan.classCount ? `Plan de ${classCount(plan.classCount)}` : FULL_MONTH);
export const shiftedLine = (plan, lastDate) => `${planLine(plan)}: ahora termina el ${dayMonth(lastDate)}.`;
export const noRoomLine = (plan, lastDate) => (plan.classCount
  ? `${planLine(plan)}: ya termina el ${dayMonth(lastDate)}, el último día del ciclo.`
  : `${FULL_MONTH}.`);
export const affectedSummary = ({ shifted, agreed, pending }) => {
  const registered = [
    agreed && `${agreed} ${agreed === 1 ? 'acuerdo registrado' : 'acuerdos registrados'}`,
    pending && `${pending} por registrar`,
  ].filter(Boolean).join(' y ');
  return [
    shifted && `A ${shifted} se les corrió una clase.`,
    registered && `${registered[0].toUpperCase()}${registered.slice(1)}.`,
  ].filter(Boolean).join(' ');
};
export const pendingCountLabel = (n) => `${n} ${n === 1 ? 'acuerdo por registrar' : 'acuerdos por registrar'}`;
export const bannerText = (pending, dates) => {
  const where = dates.length === 1
    ? `de la clase anulada del ${dayMonth(dates[0])}`
    : `de ${dates.length} clases anuladas`;
  return pending === 1
    ? `Falta registrar 1 acuerdo ${where}.`
    : `Faltan por registrar ${pending} acuerdos ${where}.`;
};

// Postponing a class (odd/tasks/class-postponements T3, S5 S6 S8).
export const POSTPONE_CLASS = 'Postergar';
export const POSTPONE_CLASS_FORM = 'Postergar clase';
export const POSTPONED_CLASS = 'Postergada';
export const UNDO_POSTPONEMENT = 'Deshacer';
export const FIELD_NEW_DATE = 'Nueva fecha';
export const POSTPONE_DATE_REQUIRED = 'Indica la nueva fecha.';
export const POSTPONE_HOURS = 'La hora de fin va después de la de inicio.';
export const POSTPONE_CLASH_HELP = 'Hay un solo salón: la clase no puede coincidir con otra clase, un alquiler o una clase suelta. Cambia la fecha o la hora.';
export const POSTPONE_OVERLAP = 'Ese día y hora chocan con otra clase, un alquiler o una clase suelta. Cambia la fecha o la hora.';
export const POSTPONE_MARKED = 'Esta clase ya tiene marcas o acuerdos de la postergación: quítalos antes de cambiarla, deshacerla o anularla.';
export const UNDO_OVERLAP = 'Otra clase o un alquiler ocupa el horario original: no se puede deshacer la postergación.';
export const POSTPONEMENTS_LOAD_ERROR = 'No pudimos cargar las clases postergadas. Inténtalo de nuevo.';
export const MISS_PLAN_SUFFIX = ' · No vino por la postergación';
export const MISS_NOTE = 'Aquí aparece quien marcaste «Por la postergación» en la asistencia de la clase postergada.';
export const stillInRoom = (room) => `Sigue en el ${room}.`;
export const enrolledLine = (n) => (n === 1
  ? 'Al único inscrito. Para él sigue siendo una clase de su plan: solo cambian el día y la hora.'
  : `A los ${n} inscritos. Para todos sigue siendo una clase de su plan: solo cambian el día y la hora.`);
export const postponeNote = (date) => `Si alguien no puede ir el ${WEEKDAY.format(new Date(`${date}T00:00:00Z`))}, no tiene falta: en la asistencia márcalo «Por la postergación» y registra en «Acuerdos» lo que converses. Si recupera en otro horario, no cuenta para sus 2 recuperaciones.`;
/** "miércoles 16". */
const weekdayNumber = (date) => `${WEEKDAY.format(new Date(`${date}T00:00:00Z`))} ${Number(date.slice(8))}`;
/** "del miércoles 16": where a moved class comes from. */
export const postponedFrom = (date) => `del ${weekdayNumber(date)}`;
/** "Pasa al sábado 19 de diciembre, 13:00–14:30". */
export const passesTo = (p) => `Pasa al ${weekdayDay(p.newDate)}, ${p.newStartsAt}–${p.newEndsAt}`;
export const postponedSubtitle = (p) => [
  longClassLabel(p.newDate, p.newStartsAt), `Postergada ${postponedFrom(p.date)}`, reasonLine(p.reason),
].filter(Boolean).join(' · ');
export const postponedAgreementFor = (p) => `Por la clase postergada ${postponedFrom(p.date)} al ${longClassLabel(p.newDate, p.newStartsAt).toLowerCase()}, a la que no vino.`;
export const postponedSummary = ({ total, agreed, pending }) => {
  const registered = [
    agreed && `${agreed} ${agreed === 1 ? 'acuerdo registrado' : 'acuerdos registrados'}`,
    pending && pendingCountLabel(pending),
  ].filter(Boolean).join(' y ');
  const who = total === 1 ? '1 persona no vino por la postergación.' : `${total} personas no vinieron por la postergación.`;
  return registered ? `${who} ${registered[0].toUpperCase()}${registered.slice(1)}.` : who;
};

// Agreements after a replacement (odd/tasks/single-class-rental-changes S5): nobody owes one.
export const REPLACEMENT_IN_USE = 'El reemplazo de esta clase tiene acuerdos registrados: quítalos antes de anularla o de quitar el reemplazo.';
export const replacementSubtitle = (r) => [
  longClassLabel(r.date, r.startsAt), givenBy(r.teacherName), reasonLine(r.reason),
].filter(Boolean).join(' · ');
export const replacementAgreementFor = (r) => `Por la clase del ${longClassLabel(r.date, r.startsAt).toLowerCase()}, que dicta ${r.teacherName} en reemplazo.`;
export const replacementSummary = ({ total, agreed }) => {
  if (!total) return 'Nadie está inscrito en esta clase.';
  return [
    `${total} ${total === 1 ? 'inscrito' : 'inscritos'}.`,
    agreed && `${agreed} ${agreed === 1 ? 'acuerdo registrado' : 'acuerdos registrados'}.`,
  ].filter(Boolean).join(' ');
};
export const REPLACEMENT_AGREEMENTS_NOTE = 'Nadie queda pendiente: registra solo a quien no esté de acuerdo con el reemplazo. El acuerdo no cambia su asistencia.';
