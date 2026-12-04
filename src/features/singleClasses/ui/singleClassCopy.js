/** Words of a single class in Mi cuenta and Mis clases (see the mockups). */
const dayFormat = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
});

export const SINGLE_CLASS_LABEL = 'Clase suelta';

// "domingo 20 de diciembre" from a "YYYY-MM-DD" day; es-PE adds a comma the mockups do not.
export const singleClassDay = (day) => dayFormat.format(new Date(`${day}T00:00:00Z`)).replace(',', '');

export const timeRange = (startsAt, endsAt) => `${startsAt} a ${endsAt}`;

/** "Clase suelta · domingo 20 de diciembre · 10:00 a 12:00". */
export const signupLine = ({ day, startsAt, endsAt }) => (
  `${SINGLE_CLASS_LABEL} · ${singleClassDay(day)} · ${timeRange(startsAt, endsAt)}`
);

/** The line under a payment: "Bachata: clase abierta, clase suelta". */
export const signupPaymentSubject = (name) => `${name}, ${SINGLE_CLASS_LABEL.toLowerCase()}`;

export const SIGNED_UP = (count) => `${count} ${count === 1 ? 'inscrito' : 'inscritos'}`;
export const moreLabel = (count) => `y ${count} ${count === 1 ? 'persona más' : 'personas más'}`;
export const ROSTER_NOTE = 'Solo ves nombres. La academia confirma los pagos y registra la asistencia.';
export const ROSTER_FAILED = 'No pudimos cargar la lista. Inténtalo de nuevo.';
export const ROSTER_LABEL = 'Inscritos a la clase suelta';
export const ABSENT_CHIP = 'Faltó';
export const SHOWN_NAMES = 6;
