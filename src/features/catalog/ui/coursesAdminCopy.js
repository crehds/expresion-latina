/**
 * Spanish copy and small text helpers of the courses admin screen. A failed
 * call shows the fixed message of its result code, never what the backend said.
 */
import { RESULT_CODES } from '../../../shared/backend/resultCodes';

export const TITLE = 'Cursos';
export const NO_COURSES = 'Todavía no hay cursos.';
export const NO_TEACHER = 'Sin profesor';
export const NEW_COURSE = 'Nuevo curso';
export const EDIT_COURSE = 'Editar';
export const DELETE_COURSE = 'Eliminar';
export const CONFIRM_DELETE = 'Sí, eliminar';
export const DELETE_THIS_COURSE = 'Eliminar curso';
export const CALENDAR_LABEL = 'Calendario semanal de cursos';
export const TABLE_TITLE = 'Todos los cursos';
export const COLUMN_COURSE = 'Curso';
export const COLUMN_SLOTS = 'Horario';
export const COLUMN_DATES = 'Fechas';
export const COLUMN_PRICE = 'Mensualidad';
export const CANCEL = 'Cancelar';
export const SAVE = 'Guardar';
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
export const FIELD_STARTS_ON = 'Inicio';
export const FIELD_ENDS_ON = 'Fin (opcional)';
export const SLOTS_TITLE = 'Horarios semanales';
export const SLOT_WEEKDAY = 'Día';
export const SLOT_STARTS = 'Desde';
export const SLOT_ENDS = 'Hasta';
export const ADD_SLOT = 'Agregar horario';
export const REMOVE_SLOT = 'Quitar horario';
export const CHOOSE = 'Elegir…';

export const ERRORS = {
  genre: 'Elige un género.',
  room: 'Elige una sala.',
  startsOn: 'Indica una fecha de inicio válida.',
  endsOn: 'El fin no puede ser antes del inicio.',
  level: 'El nivel admite hasta 60 caracteres.',
  note: 'La nota admite hasta 200 caracteres.',
  price: 'La mensualidad no puede ser negativa.',
  slots: 'Agrega al menos un horario.',
  slotTimes: 'En cada horario, la hora de fin va después de la de inicio.',
  slotRepeated: 'No repitas el mismo día y hora de inicio.',
};

export const CLASH_WARNING = 'Se cruza con otro curso en la misma sala:';
export const clashText = (name, dayName, startsAt, endsAt) => `${name}, ${dayName} ${startsAt}-${endsAt}`;

export const CYCLES_TITLE = 'Ciclos del curso';
export const NO_CYCLES = 'Este curso todavía no tiene ciclos.';
export const ADD_CYCLE = 'Agregar ciclo';
export const CYCLE_STARTS = 'Inicio del ciclo';
export const CYCLE_ENDS = 'Fin del ciclo';
export const CYCLE_OVERLAP = 'Se cruza con otro ciclo de este curso';
export const CYCLE_DATES_ERROR = 'Indica fechas válidas; el fin no puede ser antes del inicio.';
export const HOLIDAYS_IN_CYCLE = 'Feriados en el ciclo:';
export const classCount = (count) => (count === 1 ? '1 clase' : `${count} clases`);

const CODE_MESSAGES = new Map([
  [RESULT_CODES.NETWORK, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
  [RESULT_CODES.FORBIDDEN, 'No tienes permiso para esta acción o tu sesión venció. Vuelve a ingresar.'],
  [RESULT_CODES.NOT_FOUND, 'No encontramos ese registro. Puede que otra persona lo haya cambiado o que tu sesión haya vencido. Recarga la página.'],
  [RESULT_CODES.OVERLAP, CYCLE_OVERLAP],
  [RESULT_CODES.INVALID, 'Revisa los datos: alguno no es válido.'],
]);

export const errorMessage = (code) => CODE_MESSAGES.get(code) ?? 'No pudimos guardar los cambios. Inténtalo de nuevo.';

export const formatPrice = (price) => (price === null || price === undefined ? 'Sin precio' : `S/ ${Number(price).toFixed(2)}`);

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
