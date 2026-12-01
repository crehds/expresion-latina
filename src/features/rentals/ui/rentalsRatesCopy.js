/** Wording the rates page adds to the app's own (rentalsAdminCopy.js). */

export const RATES_CONTEXT = 'Con ellas se calcula el alquiler cuando no hay un monto acordado.';
export const COVERED_TITLE = 'Horas cubiertas';
export const ALL_COVERED = 'Todo el horario de la academia tiene precio.';
export const SOME_UNCOVERED = 'Hay horas sin tarifa: no se puede calcular el alquiler de esas horas hasta que registres una.';
export const segmentLabel = (startsAt, endsAt, price) => `${startsAt} a ${endsAt} · ${price} por hora`;

export const CALC_TITLE = 'Así se calcula hoy';
export const NO_CALC = 'No hay alquileres próximos que calcular.';
export const CALC_RENTAL_HEADER = 'Arrendatario';
export const CALC_HOURS_HEADER = 'Horas';
export const CALC_RENT_HEADER = 'Alquiler';
export const NO_RATE_USED = 'No usa la tarifa';
export const hoursTimes = (hours, price) => (price ? `${hours} h × ${price}` : `${hours} h`);
export const perDate = (price) => `${price} por fecha`;
export const perMonth = (price) => `${price} al mes`;
