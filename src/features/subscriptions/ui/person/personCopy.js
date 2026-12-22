/**
 * The words of the person's file and the new-subscription panel (odd/tasks/business-model-d3-people
 * S4-S6, S13), as the delivery 3 mockups write them, and the small rules that read dates and
 * validate a payment (every error at once, S13). Shared labels live in `../subscriptionsCopy`.
 */
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../../shared/dateOnly';
import { todayInLima, weekdayOf } from '../../../../shared/limaCalendar';
import { PLAN_LABEL, formatSoles } from '../subscriptionsCopy';

export const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTH = new Intl.DateTimeFormat('es-PE', { month: 'long', timeZone: 'UTC' });
export const dayOf = (iso) => Number(iso.slice(8, 10));
export const monthName = (iso) => MONTH.format(new Date(`${iso}T00:00:00Z`)).toLowerCase();

/** "Miércoles 2 de diciembre". */
export const classDateText = (iso) => `${WEEKDAYS[weekdayOf(iso)]} ${dayOf(iso)} de ${monthName(iso)}`;

/** "2, 7, 14 y 16 de diciembre" (full dates when the classes span months). */
export function classesText(dates) {
  const sameMonth = dates.every((d) => d.slice(0, 7) === dates[0].slice(0, 7));
  const parts = sameMonth ? dates.map((d) => String(dayOf(d))) : dates.map(formatDateOnlyOrNull);
  const joined = parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
  return sameMonth ? `${joined} de ${monthName(dates[0])}` : joined;
}

/** "Completo" or "Parcial: 4 clases desde el 2 de diciembre". */
export function planText({ firstClass, classCount }) {
  if (!firstClass) return PLAN_LABEL.full;
  const count = classCount === 1 ? '1 clase' : `${classCount} clases`;
  return `${PLAN_LABEL.partial}: ${count} desde el ${dayOf(firstClass)} de ${monthName(firstClass)}`;
}

export const PLAN_REFUSAL = {
  too_few: 'Escribe cuántas clases, de 1 hasta las que tiene el ciclo.',
  not_a_class: 'Elige la primera clase.',
  too_many: 'El plan pasa del final del ciclo: desde esa clase no hay tantas clases.',
};

export const AMOUNT_ERROR = 'Escribe el monto como un número de cero en adelante.';
export const PAYMENT_AMOUNT_ERROR = 'Escribe el monto como un número mayor que cero.';
export const METHOD_ERROR = 'Elige el medio de pago.';
export const DATE_ERROR = 'Elige una fecha válida.';
export const FUTURE_DATE_ERROR = 'La fecha del pago no puede ser posterior a hoy.';

const isAmount = (v) => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v));

/** The first payment's or a later payment's problems, all at once: `{ amount, method, paidOn }`. */
export function paymentErrors(payment, now = new Date()) {
  const errors = {};
  if (!isAmount(payment.amount) || Number(payment.amount) <= 0) {
    errors.amount = PAYMENT_AMOUNT_ERROR;
  }
  if (!payment.method) errors.method = METHOD_ERROR;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payment.paidOn ?? '') || Number.isNaN(Date.parse(payment.paidOn))) {
    errors.paidOn = DATE_ERROR;
  } else if (payment.paidOn > todayInLima(now)) errors.paidOn = FUTURE_DATE_ERROR;
  return errors;
}

export const amountError = (value) => (
  isAmount(value) && Number(value) >= 0 ? undefined : AMOUNT_ERROR
);

const CODE_MESSAGE = new Map([
  [RESULT_CODES.INVALID, 'Revisa los datos: alguno no es válido.'],
  [RESULT_CODES.NOT_FOUND, 'No encontramos ese registro. Puede que otra persona lo haya cambiado. Recarga la página.'],
  [RESULT_CODES.FORBIDDEN, 'No tienes permiso para esta acción o tu sesión venció. Vuelve a ingresar.'],
  [RESULT_CODES.DUPLICATE, 'Dos planes son del mismo curso. Deja un solo plan por curso.'],
  [RESULT_CODES.NETWORK, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
]);
export const refusalMessage = (code) => CODE_MESSAGE.get(code) ?? 'No pudimos guardar. Inténtalo de nuevo.';

export const COPY = {
  panelTitle: 'Nueva suscripción',
  origin: 'Qué se inscribe',
  originOptions: [
    { value: 'course', label: 'Curso' },
    { value: 'package', label: 'Paquete' },
    { value: 'custom', label: 'Paquete personalizado' },
  ],
  course: 'Curso',
  pickCourse: 'Elige el curso.',
  pack: 'Paquete',
  pickPackage: 'Elige el paquete.',
  packageCourses: 'Cursos del paquete',
  packageHint: 'Los cursos vienen con el paquete.',
  customCourses: 'Cursos del paquete personalizado',
  pickTwoCourses: 'Elige al menos dos cursos.',
  choose: 'Elige…',
  agreedAmount: 'Monto acordado',
  customAmountHint: 'Un paquete personalizado no tiene precio fijo: escribe el monto acordado.',
  partialAmountHint: 'Un plan parcial se acuerda con la persona: escribe el monto acordado.',
  payNow: 'Registrar el primer pago ahora',
  paymentTitle: 'Pago',
  cyclePlan: 'Ciclo y plan',
  create: 'Crear suscripción',
  cancel: 'Cancelar',
  saving: 'Guardando…',
  loading: 'Cargando…',
  loadError: 'No pudimos cargar los cursos y paquetes.',
  // Only the discount of a single class has no course.
  discountNotice: ({ amount, date, courseId }) => `Tiene un descuento de ${formatSoles(amount)} por ${courseId ? 'la clase anulada' : 'una clase suelta'}${date ? ` del ${dayOf(date)} de ${monthName(date)}` : ''}.`,
  discountTotal: (total) => ` Con el descuento, ${formatSoles(total)}.`,
  discountOnTyped: 'Se resta del monto acordado que escribas.',
  discountPending: 'La suscripción quedó registrada con el descuento, pero no se pudo marcar como usado. Reintenta para que no se aplique otra vez.',
  discountRetry: 'Reintentar',
  discountDone: 'Entendido',
  fullCyclePrice: (price) => `El ciclo completo cuesta ${formatSoles(price)}.`,
  packagePrice: (price) => `Precio mensual del paquete con los cursos en plan completo: ${formatSoles(price)}.`,
  packageOption: (p) => `${p.name} · ${formatSoles(p.monthlyPrice)} al mes`,
};

/** "1 de diciembre". */
export const shortDate = (iso) => `${dayOf(iso)} de ${monthName(iso)}`;

const joinList = (names) => (names.length < 2
  ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`);

/** "lunes y miércoles, 19:00 a 20:30": a cycle's days (Monday first) and hours. */
export function scheduleText(slots) {
  if (!slots?.length) return '';
  const days = [...new Set(slots.map((s) => s.weekday))]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((weekday) => WEEKDAYS[weekday].toLowerCase());
  const hours = [...new Set(slots.map((s) => `${s.startsAt} a ${s.endsAt}`))];
  return `${joinList(days)}, ${hours.join(', ')}`;
}

/** A closed cycle's dates with the year written once: "1 al 31 de diciembre de 2026". */
export function cycleRange({ startsOn, endsOn }) {
  const [year, month] = [startsOn.slice(0, 4), startsOn.slice(0, 7)];
  if (month === endsOn.slice(0, 7)) return `${dayOf(startsOn)} al ${dayOf(endsOn)} de ${monthName(endsOn)} de ${year}`;
  if (year === endsOn.slice(0, 4)) return `${shortDate(startsOn)} al ${shortDate(endsOn)} de ${year}`;
  return `${formatDateOnlyOrNull(startsOn)} al ${formatDateOnlyOrNull(endsOn)}`;
}
