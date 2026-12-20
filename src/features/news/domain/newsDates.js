/**
 * The dates of a poster (odd/tasks/news-admin S2 S3) as the admin reads them:
 * its state on a given day in Lima and the words the mockups use. Dates are
 * ISO strings ('YYYY-MM-DD'), which compare as text; a poster with no
 * `showUntil` shows until the admin deletes it.
 */
import { formatDateOnly } from '../../../shared/dateOnly';

const DAY_MONTH = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const toUtc = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};
const dayMonth = (iso) => DAY_MONTH.format(toUtc(iso));
const dayOnly = (iso) => String(Number(iso.slice(8)));

/** 'visible', 'scheduled' (starts after `today`) or 'expired' (ended before `today`). */
export function newsStatus({ showFrom, showUntil }, today) {
  if (showFrom > today) return 'scheduled';
  if (showUntil && showUntil < today) return 'expired';
  return 'visible';
}

/** Whether a poster belongs under "Visibles y programadas" rather than "Vencidas". */
export const isActive = (news, today) => newsStatus(news, today) !== 'expired';

/** "Del 7 al 15 de noviembre de 2026", "Desde el 14 de diciembre de 2026, sin fecha final". */
export function newsDates({ showFrom, showUntil }) {
  if (!showUntil) return `Desde el ${formatDateOnly(showFrom)}, sin fecha final`;
  if (showUntil === showFrom) return `El ${formatDateOnly(showFrom)}`;
  const to = formatDateOnly(showUntil);
  if (showFrom.slice(0, 7) === showUntil.slice(0, 7)) return `Del ${dayOnly(showFrom)} al ${to}`;
  if (showFrom.slice(0, 4) === showUntil.slice(0, 4)) return `Del ${dayMonth(showFrom)} al ${to}`;
  return `Del ${formatDateOnly(showFrom)} al ${to}`;
}

/**
 * The line under the form's dates: what the home page will do with them.
 * `warning` marks the one that blocks saving (the end before the start).
 */
export function visibilityLine(showFrom, showUntil, today) {
  const say = (text, warning = false) => ({ text, warning });
  if (!showFrom) return say('Elige desde qué día se mostrará la novedad.');
  if (showUntil && showUntil < showFrom) return say('La fecha final no puede ser antes de la inicial.', true);
  if (showUntil && showUntil < today) return say('Ya venció: no se muestra en la página de inicio.');
  const range = showUntil
    ? `desde el ${formatDateOnly(showFrom)} hasta el ${formatDateOnly(showUntil)}`
    : `desde el ${formatDateOnly(showFrom)} y seguirá hasta que la elimines`;
  const now = showFrom > today ? 'Todavía no se ve.' : 'Hoy ya se ve.';
  return say(`Se mostrará en la página de inicio ${range}. ${now}`);
}
