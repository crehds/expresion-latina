/** The words of the admin's single-class screens, from the approved mockups. */
import { formatDateOnly } from '../../../../shared/dateOnly';
import { weekdayOf } from '../../../../shared/limaCalendar';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import {
  AGREEMENT_HINTS, agreementLine, cancelledAgreementFor, longClassLabel, postponedFrom, reasonLine,
  weekdayDay,
} from '../../../catalog/ui/coursesAdminCopy';
import { WEEKDAYS, classDateText } from '../../../subscriptions/ui/person/personCopy';

export const LIST_TITLE = 'Clases sueltas';
export const LIST_DESCRIPTION = 'Clases únicas de la academia. Cada una tiene su fecha, su precio y sus lugares.';
export const NEW_CLASS = 'Nueva clase suelta';
export const LOADING = 'Cargando las clases sueltas…';
export const LOAD_ERROR = 'No pudimos cargar las clases sueltas. Inténtalo de nuevo.';
export const VIEW_LEGEND = 'Mostrar clases';
export const VIEWS = [
  {
    value: 'upcoming', label: 'Próximas', caption: 'Próximas clases sueltas', empty: 'No hay clases sueltas próximas. Crea una con "Nueva clase suelta".',
  },
  {
    value: 'past', label: 'Pasadas', caption: 'Clases sueltas pasadas', empty: 'Todavía no hay clases sueltas pasadas.',
  },
];
export const COLUMNS = {
  class: 'Clase',
  teacher: 'Profesor',
  when: 'Día y hora',
  price: 'Precio',
  places: 'Lugares',
  attendance: 'Asistencia',
  pending: 'Pendientes',
  actions: 'Acciones',
};
export const OPEN = 'Abrir';
export const openLabel = (name) => `Abrir ${name}`;
export const NONE = 'Ninguna';
export const FULL = 'Llena';
export const placesOf = ({ taken, places }) => `${taken} de ${places}`;
export const leftText = (left) => (left === 1 ? 'Queda 1 lugar' : `Quedan ${left} lugares`);
export const pendingText = (count) => (count === 1 ? '1 pendiente' : `${count} pendientes`);
export const cameText = (count) => (count === 1 ? '1 vino' : `${count} vinieron`);
export const confirmedText = (count) => (count === 1 ? '1 confirmada' : `${count} confirmadas`);
export const ofPlaces = (places) => `de ${places} lugares`;
export const BACK_TO_LIST = 'Volver a clases sueltas';
export const BACK_TO_CLASS = 'Volver a la clase suelta';

/** "Sábado 12 de diciembre de 2026" (the list). */
export const listDate = (iso) => `${WEEKDAYS[weekdayOf(iso)]} ${formatDateOnly(iso)}`;
/** "sábado, 12 de diciembre de 2026" (the detail). */
export const detailDate = (iso) => `${WEEKDAYS[weekdayOf(iso)].toLowerCase()}, ${formatDateOnly(iso)}`;
export const longDay = (iso) => {
  const text = classDateText(iso);
  return text.charAt(0).toLowerCase() + text.slice(1);
};

// The panel.
export const PANEL_NEW = 'Nueva clase suelta';
export const PANEL_EDIT = 'Editar clase suelta';
export const PANEL_HINT = 'Una clase única, con sus propios lugares y su propio precio.';
export const CREATE = 'Crear clase suelta';
export const SAVE = 'Guardar cambios';
export const CANCEL = 'Cancelar';
export const BLOCKED_HINT = 'Resuelve el choque para crearla.';
export const FIELDS = {
  name: 'Nombre de la clase',
  genreId: 'Género',
  teacherId: 'Profesor',
  day: 'Fecha',
  startsAt: 'Hora de inicio',
  endsAt: 'Hora de fin',
  price: 'Precio (S/)',
  places: 'Lugares',
};
export const CHOOSE = 'Elige…';
export const PRICE_HINT = 'Lo que paga cada persona.';
export const PLACES_HINT = 'Las inscripciones pendientes también ocupan lugar.';
export const ERRORS = {
  name: 'Escribe el nombre de la clase.',
  genreId: 'Elige el género.',
  teacherId: 'Elige quién da la clase.',
  day: 'Elige la fecha de la clase.',
  startsAt: 'Elige la hora de inicio.',
  endsAt: 'Elige la hora de fin.',
  price: 'Escribe el precio como un monto mayor que cero.',
  places: 'Escribe cuántos lugares hay, de 1 en adelante.',
};
export const HOURS_ERROR = 'La clase debe estar entre las 08:00 y las 22:30.';
export const ORDER_ERROR = 'La hora de fin debe ser después de la hora de inicio.';
export const takenError = (taken) => `Ya hay ${taken} inscripciones que ocupan lugar: los lugares no pueden ser menos.`;
export const fieldError = (field, code) => {
  if (code === 'hours') return HOURS_ERROR;
  if (code === 'order') return ORDER_ERROR;
  return ERRORS[field];
};
export const holidayLines = (day, name) => [
  `El ${longDay(day)} es feriado (${name}). La clase caería en un feriado.`,
  'Puedes crearla igual o elegir otra fecha.',
];
export const CLASH_HELP = 'Hay un solo salón: una clase suelta no puede coincidir con una clase de un curso, un alquiler u otra clase suelta. Cambia la fecha o la hora.';
export const SAVE_FAILURES = {
  FORBIDDEN: 'Solo la cuenta de administración puede guardar clases sueltas.',
  NOT_FOUND: 'Esa clase suelta ya no existe.',
  INVALID: 'No pudimos guardar: revisa los datos. Una clase que ya terminó no se edita y los lugares no bajan de las inscripciones que ocupan lugar.',
  NETWORK: 'No hay conexión. Revisa tu internet e inténtalo de nuevo.',
  UNKNOWN: 'No pudimos guardar la clase suelta. Inténtalo de nuevo.',
};
export const saveFailure = (code) => SAVE_FAILURES[code] ?? SAVE_FAILURES.UNKNOWN;
export const DATE_LOCKED = 'Ya hay inscripciones: para cambiar la fecha o la hora usa «Postergar».';
export const CLASH_FALLBACK = 'Choca con otra clase o alquiler del salón.';

// The detail.
export const EDIT = 'Editar';
export const BACK_NOT_FOUND = 'No encontramos esa clase suelta.';
export const DETAIL_ERROR = 'No pudimos cargar la clase suelta. Inténtalo de nuevo.';
export const priceLine = (genre, teacher, price) => `${genre} · ${teacher} · S/ ${price.toFixed(2)} por persona`;
export const PHASE_BEFORE = 'Próxima';
export const PHASE_DURING = 'En curso';
export const PHASE_AFTER = 'Ya ocurrió';
export const untilText = (days) => {
  if (days === 0) return 'Es hoy';
  return days === 1 ? 'Falta 1 día' : `Faltan ${days} días`;
};
export const absencesText = (count) => (count === 1 ? '1 falta marcada' : `${count} faltas marcadas`);
export const leftHeadline = (left) => (left === 0 ? 'Sin lugares' : leftText(left));
export const takenLine = ({
  taken, places, confirmed, pending,
}) => `${taken} de ${places} lugares ocupados · ${confirmedText(confirmed)} · ${pendingText(pending)}`;
export const PENDING_NOTE = 'Una inscripción pendiente también ocupa lugar. Si la rechazas o vence, el lugar queda libre.';
export const SIGNUPS_TITLE = 'Inscripciones';
export const SIGNUPS_CAPTION = 'Inscripciones de la clase';
export const SIGNUPS_EMPTY = 'Todavía nadie se inscribió.';
export const signupsSummary = ({
  all, pending, confirmed, agreed,
}) => [
  `Todas ${all}`, `Pendientes ${pending}`, `Confirmadas ${confirmed}`, agreed > 0 && `No van ${agreed}`,
].filter(Boolean).join(' · ');
export const SIGNUP_COLUMNS = {
  who: 'Inscrito', contact: 'Contacto', state: 'Estado', actions: 'Acciones',
};
export const WITH_ACCOUNT = 'Con cuenta';
export const WITHOUT_ACCOUNT = 'Sin cuenta';
export const DUPLICATE = 'Posible duplicado';
export const REVIEW = 'Revisar';
export const reviewLabel = (name) => `Revisar el posible duplicado de ${name}`;
export const CONTACT_KIND = { email: 'Correo', phone: 'WhatsApp' };
export const STATE = {
  pending: 'Pendiente', confirmed: 'Confirmada', rejected: 'Rechazada', expired: 'Vencida', cancelled: 'Cancelada',
};
export const FREED = 'Su lugar quedó libre';
export const CONFIRM_PAYMENT = 'Confirmar pago';
export const confirmLabel = (name) => `Confirmar el pago de ${name}`;
export const REJECT = 'Rechazar';
export const rejectLabel = (name) => `Rechazar la inscripción de ${name}`;
export const rejectedNotice = (name) => `Rechazaste la inscripción de ${name}: su lugar quedó libre y se suma a los que quedan.`;
export const PENDING_EXPIRES = 'Las inscripciones pendientes vencen cuando termina la clase, y su lugar queda libre.';
export const confirmedPeople = (count) => (count === 1 ? '1 persona confirmada' : `${count} personas confirmadas`);
export const expiredLine = (count) => (count === 1
  ? '1 inscripción pendiente venció al terminar la clase'
  : `${count} inscripciones pendientes vencieron al terminar la clase`);
export const WHO_CAME = 'Quién vino';
export const whoCameSummary = (count) => confirmedText(count);
export const COPY_NAMES = 'Copiar nombres';
export const ATTENDANCE_HINT = 'Marca solo a quien no vino. Quien no tiene falta cuenta como asistió. Solo la cuenta de administración marca asistencia.';
export const ATTENDANCE_CAPTION = 'Asistencia de la clase';
export const ATTENDANCE_COLUMNS = {
  who: 'Inscrito', contact: 'Contacto', attendance: 'Asistencia', mark: 'Marcar',
};
export const CAME = 'Asistió';
export const ABSENT = 'Faltó';
export const absenceLabel = (name) => `Marcar falta de ${name}`;
export const ATTENDANCE_EMPTY = 'Nadie confirmó su inscripción a esta clase.';
export const expiredFoot = (count) => (count === 1
  ? 'La inscripción pendiente venció al terminar la clase: no cuenta como inscrita.'
  : `Las ${count} inscripciones pendientes vencieron al terminar la clase: no cuentan como inscritas.`);
export const ACTION_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';

// Cancelling and postponing (odd/tasks/single-class-rental-changes S1 S2).
export const POSTPONE = 'Postergar';
export const CANCEL_CLASS = 'Anular clase';
export const RESTORE = 'Restaurar';
export const CANCELLED = 'Anulada';
export const POSTPONED = 'Postergada';
const plural = (n, one, many) => (n === 1 ? one : many(n));
/** "sábado 12 de diciembre, 19:00 a 21:00". */
export const slotText = ({ day, startsAt, endsAt }) => `${weekdayDay(day)}, ${startsAt} a ${endsAt}`;
export const changeSubtitle = (klass) => `${klass.name} · ${slotText(klass)}`;
/** Where a moved class was before its last move, and why it moved. */
export const beforeLine = (postponement) => [
  `Antes: ${slotText(postponement)}`, reasonLine(postponement.reason),
].filter(Boolean).join(' · ');
export const NOBODY_SIGNED_UP = 'Nadie está inscrito.';
export const cancelPaidLine = (n) => plural(
  n,
  '1 persona pagó. Después de anularla, registra lo que acuerdes con ella: otra clase, clases sin costo, un descuento o la devolución.',
  () => `${n} personas pagaron. Después de anularla, registra lo que acuerdes con cada una: otra clase, clases sin costo, un descuento o la devolución.`,
);
export const cancelUnpaidLine = (n) => plural(
  n,
  '1 persona no pagó. Solo ve el aviso en su cuenta y en el enlace de la clase.',
  () => `${n} personas no pagaron. Solo ven el aviso en su cuenta y en el enlace de la clase.`,
);
export const CANCEL_NOTE = 'La clase deja de recibir inscripciones y el salón queda libre a esa hora. Puedes restaurarla mientras no haya acuerdos registrados.';
export const postponeLine = (n) => plural(
  n,
  'La inscripción y su pago pasan a la nueva fecha.',
  () => `Las ${n} inscripciones y sus pagos pasan a la nueva fecha.`,
);
export const POSTPONE_NOTE = 'Si alguien que pagó no puede ir, registra después lo que acuerden: su lugar queda libre. El enlace de la clase avisa que cambió de fecha.';
const HAS_ABSENCES = 'Esta clase tiene faltas marcadas: quítalas antes de anularla o postergarla.';
export const CANCEL_REFUSALS = {
  [RESULT_CODES.IN_USE]: HAS_ABSENCES,
  [RESULT_CODES.INVALID]: 'Esta clase ya está anulada. Recarga la página.',
};
export const POSTPONE_REFUSALS = {
  [RESULT_CODES.IN_USE]: HAS_ABSENCES,
  [RESULT_CODES.OVERLAP]: 'Ese día y hora chocan con otra clase o un alquiler. Cambia la fecha o la hora.',
  [RESULT_CODES.INVALID]: 'Revisa la fecha y las horas: no pueden ser las que ya tiene ni haber pasado, y van entre las 08:00 y las 22:30.',
};
export const RESTORE_OVERLAP = 'Otra clase o un alquiler ocupa ese horario: no se puede restaurar la clase.';
export const POSTPONED_PLACES_NOTE = 'Las inscripciones y sus pagos pasaron a la nueva fecha. Si alguien no puede ir, registra lo que acuerden: su lugar queda libre.';
export const owedHeadline = (owed, agreed) => {
  if (owed) return plural(owed, 'Falta por registrar 1 acuerdo', () => `Faltan por registrar ${owed} acuerdos`);
  return agreed ? 'Todos los acuerdos están registrados' : 'No hay acuerdos por registrar';
};
export const paidLine = (paid, agreed) => [
  plural(paid, '1 persona pagó', () => (paid ? `${paid} personas pagaron` : 'Nadie había pagado')),
  agreed > 0 && plural(agreed, '1 acuerdo registrado', () => `${agreed} acuerdos registrados`),
].filter(Boolean).join(' · ');
const CLOSED = 'La clase ya no recibe inscripciones y el salón quedó libre a esa hora.';
export const unpaidLine = (n) => (n ? `${plural(
  n,
  'La que no pagó solo ve el aviso',
  () => `Las ${n} que no pagaron solo ven el aviso`,
)} en su cuenta y en el enlace de la clase. ${CLOSED}` : CLOSED);

// What was agreed with each person (S1 S2).
export const TO_AGREE = 'Acuerdo por registrar';
export const ONLY_TOLD = 'No pagó: solo ve el aviso';
export const NOT_GOING = 'No va';
export const recordAgreementLabel = (name) => `Registrar acuerdo con ${name}`;
export const changeAgreementLabel = (name) => `Cambiar el acuerdo con ${name}`;
export const SIGNUP_AGREEMENT_KINDS = [
  { kind: 'makeup', label: 'Va a otra clase', hint: 'Sin costo, a una clase de un curso.' },
  { kind: 'compensation', label: 'Clases sin costo', hint: 'Una clase, una semana, un mes o un curso.' },
  { kind: 'discount', label: 'Descuento en el próximo pago', hint: 'Solo si se inscribe a un curso.' },
  { kind: 'refund', label: 'Devolución', hint: 'Le devuelves lo que pagó.' },
];
export const SIGNUP_AGREEMENT_HINTS = {
  ...AGREEMENT_HINTS,
  makeup: 'Clases de los cursos en las próximas semanas.',
  discount: 'Se descuenta cuando registres su próxima suscripción, a cualquier curso. Si no se inscribe, no se aplica.',
  refund: 'Es lo que pagó. Aparece en sus pagos como devolución.',
};
export const signupAgreementLine = (agreement) => agreementLine(agreement, { makeup: 'Va a otra clase, sin costo.' });
/** The same in a postponed class, where the person's place counts. */
export const notGoingLine = (agreement) => `${signupAgreementLine(agreement)} Su lugar quedó libre.`;
export const agreementSubtitle = (signup) => `${signup.fullName} · ${signup.paid ? `pagó S/ ${signup.paid.toFixed(2)}` : 'no pagó'}`;
export const signupAgreementFor = (klass) => (klass.cancelledAt
  ? cancelledAgreementFor({ date: klass.day, startsAt: klass.startsAt })
  : `Por la clase ${postponedFrom(klass.postponements.at(-1).day)}, postergada al ${
    longClassLabel(klass.day, klass.startsAt).toLowerCase()}, a la que no puede ir. Su lugar queda libre.`);
export const AGREEMENT_DATA_ERROR = 'No pudimos cargar los cursos. Inténtalo de nuevo.';
