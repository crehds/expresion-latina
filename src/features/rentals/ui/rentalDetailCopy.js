/** The Spanish copy of the rental detail panel; the rest of its words are `rentalsAdminCopy`'s. */

export const WHEN_LABEL = 'Cuándo';
export const SINCE_LABEL = 'Desde';
export const COST_LABEL = 'Alquiler';
export const PUBLIC_LABEL = 'Horario público';
export const NOTE_LABEL = 'Nota';
export const MONTHS_TITLE = 'Pagos por mes';
export const DATES_TITLE = 'Próximas fechas';
export const SEE_ALL_DATES = 'Ver todas las fechas';

const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/** "Jueves y viernes, de 15:00 a 17:00"; `dayNames` come in week order. */
export function repeatingWhen(dayNames, startsAt, endsAt) {
  const names = dayNames.map(lower);
  const joined = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}, de ${startsAt} a ${endsAt}`;
}

export const singleWhen = (date, startsAt, endsAt) => `${date}, de ${startsAt} a ${endsAt}`;
// The label already says "Desde", so the value starts at the date.
export const since = (startsOn, endsOn) => (endsOn ? `${startsOn} hasta ${endsOn}` : `${startsOn}, sin fecha de fin`);
export const perDate = (rent) => `${rent} por fecha`;
export const hourlyCost = (hourly, perDateRent) => `${hourly} por hora, ${perDate(perDateRent)}`;
export const monthlyCost = (rent) => `Renta mensual acordada: ${rent}`;
export const prorated = (kept, total) => `proporcional: ${kept} de ${total} fechas`;
export const monthLine = (count, rent, paid, proratedText = null) => `${count} ${count === 1 ? 'fecha' : 'fechas'} · ${rent} · pagado ${paid}${proratedText ? ` · ${proratedText}` : ''}`;
export const owes = (amount) => `Debe ${amount}`;
export const rentAndState = (rent, state) => `${rent} · ${state}`;
