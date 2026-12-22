/** The words of postponing a rental and of its agreements, as the boards write them. */
import { dayMonth, weekdayDay } from '../../catalog/ui/coursesAdminCopy';
import { repeatingWhen } from './rentalDetailCopy';
import { METHOD_NAMES, formatPrice, monthLabel } from './rentalsAdminCopy';

export { dayMonth, stillInRoom } from '../../catalog/ui/coursesAdminCopy';

export const POSTPONE = 'Postergar';
export const POSTPONE_TITLE = 'Postergar alquiler';
export const NEW_DATE = 'Nueva fecha';
export const REASON_LABEL = 'Motivo (opcional)';
export const PRIVATE_HINT = 'Solo lo ve la administración.';
export const SAME_SLOT = 'Elige una fecha u horario distintos.';
export const DATE_PAST = 'La nueva fecha ya pasó.';
export const POSTPONE_INVALID = 'No pudimos postergar el alquiler. Revisa la fecha y el horario, o recarga la página.';

export const slotSubtitle = (name, date, startsAt, endsAt) => `${name} · ${weekdayDay(date)}, ${startsAt} a ${endsAt}`;
// "Miércoles 16 de diciembre de 2026"
export const fullDate = (date) => {
  const day = weekdayDay(date);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} de ${date.slice(0, 4)}`;
};
// "jueves y viernes, 15:00 a 17:00"
export const repeatingSubtitle = (name, dayNames, startsAt, endsAt) => `${name} · ${repeatingWhen(dayNames, startsAt, endsAt).toLowerCase().replace(', de ', ', ')}`;
// "miércoles 9"
const weekdayNumber = (date) => `${weekdayDay(date).split(' ')[0]} ${Number(date.slice(8))}`;
export const postponeNote = (rent, date, startsAt, endsAt) => `El alquiler de ${rent} y lo que ya pagó pasan a la nueva fecha. El salón queda libre el ${weekdayNumber(date)} de ${startsAt} a ${endsAt}.`;

export const POSTPONED = 'Postergado';
export const before = ({
  date, startsAt, endsAt, reason,
}) => `Antes: ${weekdayDay(date)}, ${startsAt} a ${endsAt}.${reason ? ` Motivo: ${reason}` : ''}`;
export const reasonLine = (reason) => `Motivo: ${reason}`;
export const paidAmount = (paid) => `pagó ${paid}`;
export const returned = (amount) => `devuelto ${amount}`;

export const AGREEMENTS_TITLE = 'Acuerdos con el arrendatario';
export const NO_AGREEMENTS = 'Todavía no hay acuerdos registrados. Anota lo que conversaron, haya o no devolución.';
export const REGISTER = 'Registrar acuerdo';
export const REMOVE = 'Quitar';
export const removeLabel = (date) => `Quitar el acuerdo del ${date}`;
export const CONFIRM_REMOVE = '¿Quitar este acuerdo?';
export const REFUNDS_TITLE = 'Devoluciones';
export const refundLine = ({ amount, method, refundedOn }) => `Devolución de ${formatPrice(amount)} por ${METHOD_NAMES[method].toLowerCase()}, el ${dayMonth(refundedOn)}.`;

export const MONTH_LABEL = 'Mes';
export const MONTH_HINT = 'El acuerdo queda en los pagos de ese mes.';
export const WHAT_LABEL = 'Qué acordaron';
export const HAD_REFUND = 'Hubo una devolución';
export const AMOUNT_LABEL = 'Monto devuelto';
export const paidForRental = (paid) => `Pagó ${paid} por este alquiler.`;
export const paidInMonth = (month, paid) => `En ${monthLabel(month).split(' ')[0].toLowerCase()} pagó ${paid}.`;
export const refundLimit = (amount) => `Puedes devolver hasta ${amount}.`;
export const SAVE_AGREEMENT = 'Guardar acuerdo';
export const TEXT_REQUIRED = 'Escribe qué acordaron.';
export const TEXT_TOO_LONG = 'El acuerdo admite hasta 500 caracteres.';
export const REFUND_DATE_INVALID = 'Elige una fecha válida para la devolución.';
