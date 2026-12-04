/** Words of Mis suscripciones and Mis pagos (delivery 3 mockups, Publico-Cuenta). */
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { authErrorMessage } from '../../../accounts/ui/authCopy';
import { ORIGIN_LABEL, PLAN_LABEL } from '../subscriptionsCopy';

export const NO_SUBSCRIPTIONS = 'Todavía no tienes suscripciones.';
export const NO_PAYMENTS = 'Todavía no hay pagos registrados.';
export const PENDING_NOTE = 'La academia confirmará tu inscripción cuando registre tu pago.';
export const RENEW_NOTE = 'Si tu suscripción está por terminar o ya terminó, escríbenos por WhatsApp para renovarla.';
export const CANCEL_REQUEST = 'Anular solicitud';
export const CANCEL_QUESTION = '¿Anular esta solicitud? Podrás volver a pedirla cuando quieras.';
export const CONFIRM_CANCEL = 'Sí, anular la solicitud';
export const KEEP_REQUEST = 'No, mantenerla';
export const reasonText = (reason) => `Motivo: ${reason}`;
export const LOAD_FAILED = 'No pudimos cargar tus suscripciones. Inténtalo de nuevo.';

const CANCEL_ERRORS = new Map([
  [RESULT_CODES.EXPIRED, 'La solicitud ya venció.'],
  [RESULT_CODES.NOT_FOUND, 'No encontramos esa solicitud.'],
  [RESULT_CODES.INVALID, 'Esa solicitud ya no está pendiente.'],
]);
export const cancelErrorMessage = (code) => CANCEL_ERRORS.get(code) ?? authErrorMessage(code);

const utc = (isoDate) => new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
const monthYear = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const limaDay = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long', timeZone: 'America/Lima' });
const capitalized = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Diciembre de 2026", from the first day of a cycle. */
/** A cycle's month, "YYYY-MM" (the month it counts in), as "Diciembre de 2026". */
export const cycleMonthText = (month) => capitalized(monthYear.format(utc(`${month}-01`)));

/**
 * What a request is called: its package, or the courses of its plans ("Salsa · Principiantes").
 * `names` maps a course id to its name; without it (the catalog was not read) today's label.
 */
export function subscriptionTitle({ origin, packageName, plans }, names) {
  const read = names ? plans.map((p) => names.courses.get(p.courseId)).filter(Boolean) : [];
  return packageName ?? (read.length > 0 ? read.join(' + ') : ORIGIN_LABEL[origin]);
}

const monthOf = ({ plans }, names) => {
  const month = names?.cycles.get(plans[0]?.cycleId);
  return month ? cycleMonthText(month) : null;
};

/** "Paquete · Completo · Diciembre de 2026"; partial adds "4 clases", "desde el 1 de diciembre". */
export function subscriptionLine(subscription, names = null) {
  const { origin, plans } = subscription;
  const plan = plans[0];
  const parts = [ORIGIN_LABEL[origin] ?? ORIGIN_LABEL.custom];
  if (plan) {
    parts.push(plan.classCount ? PLAN_LABEL.partial : PLAN_LABEL.full);
    if (plan.classCount) {
      parts.push(`${plan.classCount} ${plan.classCount === 1 ? 'clase' : 'clases'}`);
    }
  }
  const month = monthOf(subscription, names);
  if (month) {
    parts.push(month);
  }
  if (plan?.firstClass) {
    parts.push(`desde el ${dayMonth.format(utc(plan.firstClass))}`);
  } else if (subscription.createdAt) {
    // No first class yet (a pending request): the day it was asked for.
    parts.push(`desde el ${limaDay.format(new Date(subscription.createdAt))}`);
  }
  return parts.join(' · ');
}

/** The line under a payment ("Salsa + Bachata, diciembre, completo"), or the name alone. */
export function paymentSubject(subscription, names = null) {
  const title = subscriptionTitle(subscription, names);
  const month = monthOf(subscription, names);
  const plan = subscription.plans[0];
  if (!month || !plan) {
    return title;
  }
  const label = plan.classCount ? PLAN_LABEL.partial : PLAN_LABEL.full;
  return `${title}, ${month.split(' ')[0].toLowerCase()}, ${label.toLowerCase()}`;
}
