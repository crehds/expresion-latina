/** The Spanish copy of the Lista page; the rest of its words are `rentalsAdminCopy`'s. */

export const EVERY_WEEK = 'Cada semana';
export const WHEN_HEADER = 'Cuándo';
export const SEE = 'Ver';
export const seeLabel = (name) => `${SEE} ${name}`;
export const agreedRent = (rent) => `${rent} al mes, acordado`;
export const monthPaid = (month) => `${month} pagado`;
export const monthOwes = (month, amount) => `${month} debe ${amount}`;
export const monthOverpaid = (month, extra) => `${month} · Pagado de más: ${extra}`;

const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/** "Jueves y viernes, 15:00–17:00"; `dayNames` come in week order. */
export function repeatingWhen(dayNames, startsAt, endsAt) {
  const names = dayNames.map(lower);
  const joined = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}, ${startsAt}–${endsAt}`;
}
