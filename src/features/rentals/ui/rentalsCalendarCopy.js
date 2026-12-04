/** The words of the Calendario page that `rentalsAdminCopy` does not hold. */
import { formatDateOnly } from '../../../shared/dateOnly';

export const CALENDAR_REGION = 'Calendario de la semana';
export const LEGEND_LABEL = 'Leyenda';
export const LEGEND_RENTAL = 'Alquiler';
export const LEGEND_CLASS = 'Clase';
export const LEGEND_CANCELLED = 'Clase anulada';
export const LEGEND_REPEATS = 'Se repite cada semana';
export const HINT = 'Elige un horario libre para alquilarlo. Elige un alquiler para ver su detalle.';

export const roomAndWeek = (room, first, last) => `${room} · Semana del ${formatDateOnly(first)} al ${formatDateOnly(last)}`;
