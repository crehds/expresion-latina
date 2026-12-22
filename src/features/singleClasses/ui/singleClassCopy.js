/** Words of a single class in Mi cuenta and Mis clases (see the mockups). */
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { METHOD_LABEL, formatSoles } from '../../subscriptions/ui/subscriptionsCopy';

const dayFormat = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
});

export const SINGLE_CLASS_LABEL = 'Clase suelta';

// "domingo 20 de diciembre" from a "YYYY-MM-DD" day; es-PE adds a comma the mockups do not.
export const singleClassDay = (day) => dayFormat.format(new Date(`${day}T00:00:00Z`)).replace(',', '');

export const timeRange = (startsAt, endsAt) => `${startsAt} a ${endsAt}`;

/** "Clase suelta · domingo 20 de diciembre · 10:00 a 12:00"; a cancelled one "era el …". */
export const signupLine = ({
  day, startsAt, endsAt, cancelled = false,
}) => (
  `${SINGLE_CLASS_LABEL} · ${cancelled ? 'era el ' : ''}${singleClassDay(day)} · ${timeRange(startsAt, endsAt)}`
);

// A class that was cancelled or changed its date (odd/tasks/single-class-rental-changes S1 S2).
export const CLASS_CANCELLED = 'Clase anulada';
export const NOT_GOING = 'No vas';
const agreementText = ({
  kind, amount, method, refundedOn,
}) => ({
  makeup: 'vas a otra clase, sin costo.',
  compensation: 'clases sin costo.',
  discount: `descuento de ${formatSoles(amount)} en tu próximo pago.`,
  refund: `devolución de ${formatSoles(amount)} por ${METHOD_LABEL[method]?.toLowerCase()}, el ${formatDateOnlyOrNull(refundedOn)}.`,
})[kind];
/** What happened to the class and what the person has; null for one that nothing happened to. */
export const changeNote = ({
  cancelled, movedFrom, agreement, paid,
}) => {
  if (!cancelled && !movedFrom) return null;
  const what = cancelled ? 'La clase se anuló.'
    : `Cambió de fecha: era el ${singleClassDay(movedFrom.day)}, de ${timeRange(movedFrom.startsAt, movedFrom.endsAt)}.`;
  if (agreement) return `${what} Acuerdo: ${agreementText(agreement)}`;
  if (!cancelled) return `${what} Tu inscripción sigue valiendo.`;
  return `${what} ${paid > 0
    ? 'La academia acordará contigo qué hacer con tu pago.'
    : 'No pagaste esta inscripción, así que no tienes nada pendiente.'}`;
};

/** The line under a payment: "Bachata: clase abierta, clase suelta". */
export const signupPaymentSubject = (name) => `${name}, ${SINGLE_CLASS_LABEL.toLowerCase()}`;

export const SIGNED_UP = (count) => `${count} ${count === 1 ? 'inscrito' : 'inscritos'}`;
export const moreLabel = (count) => `y ${count} ${count === 1 ? 'persona más' : 'personas más'}`;
export const ROSTER_NOTE = 'Solo ves nombres. La academia confirma los pagos y registra la asistencia.';
export const ROSTER_FAILED = 'No pudimos cargar la lista. Inténtalo de nuevo.';
export const ROSTER_LABEL = 'Inscritos a la clase suelta';
export const ABSENT_CHIP = 'Faltó';
export const SHOWN_NAMES = 6;
