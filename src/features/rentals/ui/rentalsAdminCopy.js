/** The Spanish copy of the rentals and renters screens. Every message is fixed text. */

import { monthLabel } from '../../catalog/ui/coursesAdminCopy';

export { formatPrice, monthLabel } from '../../catalog/ui/coursesAdminCopy';

// Results: a code maps to a fixed message, never to the text of the error.
const SAVE_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';
export const NOT_FOUND = 'No encontramos ese registro. Puede que otra persona lo haya cambiado o que tu sesión haya vencido. Recarga la página.';
const FORBIDDEN = 'No tienes permiso para hacer este cambio.';
const NETWORK = 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.';
const GENERIC = { NOT_FOUND, FORBIDDEN, NETWORK };
/** `own` maps the codes a screen says in its own words. */
export const errorMessage = (code, own = {}) => own[code] ?? GENERIC[code] ?? SAVE_ERROR;

export const LOADING = 'Cargando…';
export const RETRY = 'Reintentar';
export const CANCEL = 'Cancelar';
export const SAVE = 'Guardar cambios';
export const EDIT = 'Editar';
export const DELETE = 'Eliminar';
export const ACTIONS_HEADER = 'Acciones';
export const NOTE_LABEL = 'Nota (opcional)';

// Renters
export const RENTERS_TITLE = 'Arrendatarios';
export const RENTERS_LOAD_ERROR = 'No pudimos cargar los arrendatarios. Inténtalo de nuevo.';
export const RENTERS_CAPTION = 'Lista de arrendatarios';
export const NO_RENTERS = 'Todavía no hay arrendatarios.';
export const NEW_RENTER = 'Nuevo arrendatario';
export const CREATE_RENTER = 'Crear arrendatario';
export const NAME_HEADER = 'Nombre';
export const PHONE_HEADER = 'Teléfono';
export const EMAIL_HEADER = 'Correo';
export const NOTE_HEADER = 'Nota';
export const NAME_LABEL = 'Nombre';
export const PHONE_LABEL = 'Teléfono (opcional)';
export const EMAIL_LABEL = 'Correo (opcional)';
export const NAME_REQUIRED = 'Escribe el nombre del arrendatario.';
export const NAME_TOO_LONG = 'El nombre admite hasta 120 caracteres.';
export const PHONE_TOO_LONG = 'El teléfono admite hasta 40 caracteres.';
export const EMAIL_INVALID = 'El correo debe tener entre 3 y 254 caracteres.';
export const NOTE_TOO_LONG = 'La nota admite hasta 500 caracteres.';
export const RENTER_ERRORS = { IN_USE: 'No se puede eliminar: este arrendatario tiene alquileres.' };
export const confirmDeleteRenter = (name) => `¿Eliminar al arrendatario ${name}?`;

// Rentals: the titles of its pages are the entries of the admin menu.
export const CALENDAR_TITLE = 'Calendario';
export const LIST_TITLE = 'Lista';
export const RATES_PAGE_TITLE = 'Tarifas';
export const RENTALS_LOAD_ERROR = 'No pudimos cargar los alquileres. Inténtalo de nuevo.';
export const RENTALS_CAPTION = 'Lista de alquileres';
export const NO_RENTALS = 'No hay alquileres en esta lista.';
export const WHEN_LEGEND = 'Mostrar alquileres';
export const UPCOMING = 'Próximos';
export const PAST = 'Pasados';
export const NEW_RENTAL = 'Nuevo alquiler';
export const CREATE_RENTAL = 'Crear alquiler';
export const PAYMENTS = 'Pagos';
export const DATE_HEADER = 'Fecha';
export const HOURS_HEADER = 'Horario';
export const RENTER_HEADER = 'Arrendatario';
export const RENT_HEADER = 'Alquiler';
export const STATUS_HEADER = 'Estado';
export const PAID = 'Pagado';
export const PENDING = 'Pendiente';
export const overpaid = (extra) => `Pagado de más: ${extra}`;
export const pendingStatus = (missing) => `${PENDING} · falta ${missing}`;
// "19:00–20:30", with an en dash, as the mockups write hours.
export const timeRange = (startsAt, endsAt) => `${startsAt}–${endsAt}`;
export const confirmDeleteRental = (date) => `¿Eliminar el alquiler del ${date}?`;
export const CANCELLED = 'Cancelado';
export const cancelledStatus = (reason) => (reason ? `${CANCELLED} · ${reason}` : CANCELLED);
export const CANCEL_RENTAL = 'Cancelar alquiler';
export const CANCEL_DATE = 'Cancelar fecha';
export const RESTORE = 'Restaurar';
export const CONFIRM_CANCEL = 'Confirmar cancelación';
export const REASON_LABEL = 'Motivo';
export const REASON_HINT = 'Opcional.';
export const REASON_TOO_LONG = 'El motivo admite hasta 500 caracteres.';
export const CANCEL_FROM_LABEL = 'Desde';
export const CANCEL_FROM_INVALID = 'Elige una fecha válida.';

export const RENTER_LABEL = 'Arrendatario';
export const ROOM_LABEL = 'Salón';
export const DATE_LABEL = 'Fecha';
export const FROM_LABEL = 'Desde';
export const TO_LABEL = 'Hasta';
export const RENT_LABEL = 'Alquiler';
export const CHOOSE = 'Elige…';
export const NO_RENTERS_YET = 'Todavía no hay arrendatarios.';
export const ADD_RENTER_LINK = 'Registra un arrendatario';
export const RENTER_REQUIRED = 'Elige quién alquila.';
export const DATE_INVALID = 'Elige una fecha válida.';
export const TIMES_INVALID = 'Elige la hora de inicio y la de fin.';
export const RENT_INVALID = 'Escribe el alquiler como un monto de cero en adelante.';
export const NO_RATE = 'No hay una tarifa que cubra este horario: escribe el alquiler.';
export const OUTSIDE_HOURS = 'El alquiler debe estar entre las 08:00 y las 22:30, y empezar antes de terminar.';
export const clashWithClass = (name, startsAt, endsAt) => `Choca con la clase de ${name}, de ${startsAt} a ${endsAt}.`;
export const clashWithRental = (renter, startsAt, endsAt) => `Choca con el alquiler de ${renter}, de ${startsAt} a ${endsAt}.`;
export const CANCEL_CLASS = 'Anular esa clase';
export const confirmCancelClass = (name, date, startsAt, endsAt) => `¿Anular la clase de ${name} del ${date}, de ${startsAt} a ${endsAt}?`;
export const RENTAL_ERRORS = {
  IN_USE: 'No se puede eliminar: tiene pagos o acuerdos registrados. Cancélalo para liberar el horario y conservarlos.',
  OVERLAP: 'Ese horario ya está ocupado por una clase o por otro alquiler.',
  INVALID: 'El alquiler debe estar dentro del horario de la academia (08:00 a 22:30).',
};
export const CANCEL_ERRORS = {
  DUPLICATE: 'Esa clase ya estaba anulada. Recarga la página.',
  INVALID: 'Esa clase ya no existe en esa fecha. Recarga la página.',
};
export const PUBLIC_TITLE_LABEL = 'Texto para el horario público';
export const PUBLIC_TITLE_HINT = 'Si lo dejas vacío, el horario público muestra "Espacio alquilado".';
export const PUBLIC_TITLE_TOO_LONG = 'El texto del horario público admite hasta 80 caracteres.';
export const PUBLIC_DEFAULT = 'Espacio alquilado';
export const REPEATS_LABEL = 'Se repite cada semana';
export const DAYS_LEGEND = 'Días en que se repite';
export const START_TIME_LABEL = 'Hora de inicio';
export const END_TIME_LABEL = 'Hora de fin';
export const UNTIL_HINT = 'Si lo dejas vacío, el alquiler sigue "Hasta nuevo aviso".';
export const MONTHLY_RENT_LABEL = 'Renta mensual acordada';
export const MONTHLY_RENT_HINT = 'Si lo dejas vacío, se cobran las horas por la tarifa, según las fechas de cada mes.';
export const DAYS_REQUIRED = 'Elige al menos un día de la semana.';
export const UNTIL_BEFORE_START = 'La fecha final no puede ser anterior a la inicial.';
export const repeatClash = (date, text) => `${date}: ${text}`;
export const classNameOf = (genre, level) => (level ? `${genre} · ${level}` : genre);
export const singleClassNameOf = (name) => `Clase suelta · ${name}`;

// Payments
export const paymentsTitle = (name) => `Pagos ${name}`;
export const SUMMARY_RENT = 'Alquiler';
export const SUMMARY_PAID = 'Pagado';
export const SUMMARY_MISSING = 'Falta';
export const NO_PRICE = 'Sin precio';
export const NO_PAYMENTS = 'Todavía no hay pagos.';
export const PAYMENTS_CAPTION = 'Pagos registrados';
export const PAID_ON_HEADER = 'Fecha';
export const AMOUNT_HEADER = 'Monto';
export const METHOD_HEADER = 'Medio';
export const AMOUNT_LABEL = 'Monto';
export const METHOD_LABEL = 'Medio';
export const PAID_ON_LABEL = 'Fecha';
export const ADD_PAYMENT = 'Registrar pago';
export const METHOD_NAMES = {
  cash: 'Efectivo', qr: 'QR', transfer: 'Transferencia', card: 'Tarjeta',
};
export const AMOUNT_INVALID = 'El monto debe ser mayor que cero.';
export const PAID_ON_INVALID = 'Elige una fecha válida para el pago.';
export const PAYMENT_ERRORS = { INVALID: 'No pudimos registrar ese pago. Revisa el monto y la fecha.' };
export const removePayment = (date) => `Eliminar pago del ${date}`;
export const CLOSE = 'Cerrar';
export const MONTH_LEGEND = 'Mes de los pagos';
export const HOW_MUCH_MISSING = 'Cuánto falta';
export const REGISTER_PAYMENT = 'Registrar un pago';
export const TOTAL_PAID = 'Total pagado';
export const NO_NOTE = 'Sin nota';
export const AMOUNT_HINT = 'Es lo que falta. Puedes pagar menos.';
export const willBePaid = (amount) => `Quedará pagado: ${amount}`;
export const paidBar = (paid, rent) => `Pagado ${paid} de ${rent}`;
export const whenAndCost = (when, cost) => `${when} · ${cost}`;
export const methodLine = (date, method, note) => `${date} · ${method} · ${note}`;
// "Diciembre 2026", as the mockup writes a month (monthLabel says "Diciembre de 2026").
export const monthOption = (month) => monthLabel(month).replace(' de ', ' ');
export const monthDates = (count, month) => `${count} ${count === 1 ? 'fecha' : 'fechas'} de ${monthLabel(month).split(' ')[0].toLowerCase()}`;
/** How much of the rent was paid, in words; `paidCents` is a whole number of cents. */
export function paidWords(paidCents, rentCents) {
  if (paidCents === 0) return 'todavía no pagaste';
  if (paidCents >= rentCents) return 'pagaste todo';
  if (paidCents * 2 === rentCents) return 'pagaste la mitad';
  return `pagaste el ${Math.floor((paidCents * 100) / rentCents)} %`;
}

const SHORT_DATE = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
/** "30 nov 2026" for '2026-11-30'; the date is read in UTC, as `formatDateOnly` does. */
export const shortDate = (isoDate) => SHORT_DATE.format(new Date(`${isoDate}T00:00:00Z`)).replace('.', '');
export const CONFIRM_REMOVE_PAYMENT = '¿Eliminar este pago?';

// Rentals that repeat
export const REPEATING_TITLE = 'Alquileres que se repiten';
export const NO_REPEATING = 'Todavía no hay alquileres que se repitan.';
export const MONTH_HEADER = 'Mes';
export const DATES_HEADER = 'Fechas';
const UNTIL_NOTICE = 'Hasta nuevo aviso';
export const confirmDeleteRepeating = (name) => `¿Eliminar el alquiler ${name}?`;
export const repeatingName = (renter) => `${renter} (se repite)`;
export const period = (startsOn, endsOn) => (endsOn ? `Desde ${startsOn} hasta ${endsOn}` : `Desde ${startsOn} · ${UNTIL_NOTICE}`);
export const cancelledSince = (date, reason) => `Cancelado desde ${date}${reason ? ` · ${reason}` : ''}`;
export const monthsCaption = (name) => `Meses de ${name}`;
export const upcomingCaption = (name) => `Próximas fechas de ${name}`;
export const NO_UPCOMING = 'No hay fechas en las próximas ocho semanas.';
export const cancelDateLabel = (date) => `${CANCEL_DATE} ${date}`;
export const restoreDateLabel = (date) => `${RESTORE} fecha ${date}`;

// Hourly rate
export const RATES_TITLE = 'Tarifa por hora';
export const RATES_CAPTION = 'Tarifas por hora';
export const NO_RATES = 'Todavía no hay una tarifa: no se puede calcular el alquiler hasta que registres una.';
export const ADD_RATE = 'Agregar tarifa';
export const NEW_RATE = 'Nueva tarifa';
export const EDIT_RATE = 'Editar tarifa';
export const SAVE_RATE = 'Guardar tarifa';
export const PRICE_HEADER = 'Precio por hora';
export const PRICE_LABEL = 'Precio por hora';
export const PRICE_INVALID = 'Escribe el precio como un monto de cero en adelante.';
export const RATE_ERRORS = { OVERLAP: 'Ese rango se cruza con otra tarifa.' };
export const rateName = (startsAt, endsAt, room = '') => `tarifa de ${startsAt} a ${endsAt}${room ? ` en ${room}` : ''}`;
export const CONFIRM_DELETE_RATE = '¿Eliminar esta tarifa?';

// Room agenda
export const AGENDA_TITLE = 'Agenda de la sala';
export const PREVIOUS_WEEK = 'Semana anterior';
export const NEXT_WEEK = 'Semana siguiente';
export const THIS_WEEK = 'Esta semana';
export const AGENDA_FREE = 'Libre';
export const AGENDA_CANCELLED = 'Anulada';
export const RENT_GAP = 'Alquilar';
export const agendaRental = (renter) => `Alquiler · ${renter}`;
export const rentGapLabel = (day, startsAt, endsAt) => `Alquilar el ${day} de ${startsAt} a ${endsAt}`;
export const AGENDA_DAYS = 'Días de la semana';
export const freeTime = (minutes) => {
  if (minutes <= 0) return 'Sin horas libres';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${[hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(' ')} libres`;
};
