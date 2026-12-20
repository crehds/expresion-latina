/** Words of the teacher's "Mis clases" (mockup Profesor-MisClases); shared: courseAttendanceCopy */
import { classDay } from '../courseAttendanceCopy';
import { dayAndMonth } from '../account/attendanceWords';

export const TITLE = 'Mis clases';
export const INTRO = 'Ves quién está inscrito en tus clases y cómo va la asistencia. Solo la academia registra la asistencia: tú no puedes marcarla ni cambiarla. Tampoco ves teléfonos ni correos de las alumnas y los alumnos.';
export const NO_CLASSES_TITLE = 'Todavía no tienes clases';
/** The empty state; the academy's WhatsApp number comes from the site's contact data. */
export const noClassesText = (whatsapp) => (
  `Cuando la academia te asigne una clase, la verás aquí. Si crees que falta alguna, escríbenos por WhatsApp${whatsapp ? ` al ${whatsapp}` : ''}.`
);

/** "No hay clase el 8, 9 y 25 de diciembre (feriados).", or null without holidays (one month). */
export const holidaysLine = (days) => {
  if (days.length === 0) return null;
  const numbers = days.map((d) => Number(d.slice(8, 10)));
  const list = numbers.length > 1
    ? `${numbers.slice(0, -1).join(', ')} y ${numbers[numbers.length - 1]}`
    : `${numbers[0]}`;
  const month = dayAndMonth(days[0]).split(' de ')[1];
  return `No hay clase el ${list} de ${month} (${numbers.length > 1 ? 'feriados' : 'feriado'}).`;
};
export const LOADING = 'Cargando tus clases…';
export const LOAD_FAILED = 'No pudimos cargar tus clases. Inténtalo de nuevo.';
export const RETRY = 'Reintentar';
export const ROSTER_LABEL = 'Lista de la clase';
export const ROSTER_FAILED = 'No pudimos cargar la lista de esta clase.';
export const MAKEUP_HERE = 'Recupera aquí';
export const MAKEUP_NOTE = '«Recupera aquí» es una persona que falta a otra clase y la recupera en esta. Solo ves nombres y asistencia.';
// The owner, 2026-12-09: a person who did not give consent shows no name, only this word.
export const PARTICIPANT = 'Participante';
export const HIDDEN_NAME_NOTE = '«Participante» es una persona que no dio su consentimiento para mostrar su nombre.';
export const ATTENDED = 'Asistió';
export const ABSENT = 'Faltó';
export const ENROLLED = 'Inscrito';
export const WHEN = { past: 'Pasada', today: 'Hoy', next: 'Próxima' };

const plural = (n, one, many) => (n === 1 ? one : many);

/** "5 personas: 4 inscritas y 1 que recupera", before the class. */
export const beforeSummary = ({ enrolled, makeups }) => {
  const total = enrolled + makeups;
  const recover = makeups > 0 ? ` y ${makeups} que ${plural(makeups, 'recupera', 'recuperan')}` : '';
  return `${total} ${plural(total, 'persona', 'personas')}: ${enrolled} ${plural(enrolled, 'inscrita', 'inscritas')}${recover}`;
};

/** "4 asistieron · 1 faltó", once the class ended. */
export const afterSummary = ({ attended, absent, missed = 0 }) => (
  `${attended} ${plural(attended, 'asistió', 'asistieron')} · ${absent} ${plural(absent, 'faltó', 'faltaron')}${missed > 0 ? ` · ${missed} no vino por la postergación` : ''}`
);

/** What the page says of when the class is. */
export const momentLine = ({
  ended, today, startsAt, date,
}) => {
  if (ended) return 'La clase ya terminó';
  return today ? `La clase es hoy a las ${startsAt}` : `La clase es el ${classDay(date)}`;
};

// A postponed class (odd/tasks/class-postponements S8; Profesor-MisClases): "miércoles 16" is
// the day it was moved from, "sábado 19" the day it moved to (`classDay` without the month).
export const postponedFrom = (day) => `Postergada del ${day}`;
export const postponedTo = (day) => `Postergada al ${day}`;
export const POSTPONEMENT_MISS = 'No vino por la postergación';
