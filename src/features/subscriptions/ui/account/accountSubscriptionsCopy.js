/** Words of Mis suscripciones and Mis pagos (delivery 3 mockups, Publico-Cuenta). */
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { authErrorMessage } from '../../../accounts/ui/authCopy';
import { ORIGIN_LABEL, PLAN_LABEL } from '../subscriptionsCopy';

export const NO_SUBSCRIPTIONS = 'Todavía no tienes suscripciones.';
export const NO_PAYMENTS = 'Todavía no hay pagos registrados.';
export const PENDING_NOTE = 'La academia confirmará tu inscripción cuando registre tu pago.';
export const RENEW_NOTE = 'Si tu membresía está por terminar o ya terminó, escríbenos por WhatsApp para renovarla.';
export const CANCEL_REQUEST = 'Anular solicitud';
export const CANCEL_QUESTION = '¿Anular esta solicitud? Podrás volver a pedirla cuando quieras.';
export const CONFIRM_CANCEL = 'Sí, anular la solicitud';
export const KEEP_REQUEST = 'No, mantenerla';
export const LOAD_FAILED = 'No pudimos cargar tus suscripciones. Inténtalo de nuevo.';

const CANCEL_ERRORS = new Map([
  [RESULT_CODES.EXPIRED, 'La solicitud ya venció.'],
  [RESULT_CODES.NOT_FOUND, 'No encontramos esa solicitud.'],
  [RESULT_CODES.INVALID, 'Esa solicitud ya no está pendiente.'],
]);
export const cancelErrorMessage = (code) => CANCEL_ERRORS.get(code) ?? authErrorMessage(code);

/** "Paquete · Completo", or "Curso · Parcial · 4 clases". */
export function subscriptionLine({ origin, plans }) {
  const plan = plans[0];
  const parts = [ORIGIN_LABEL[origin] ?? ORIGIN_LABEL.custom];
  if (plan) {
    parts.push(plan.classCount ? PLAN_LABEL.partial : PLAN_LABEL.full);
    if (plan.classCount) {
      parts.push(`${plan.classCount} ${plan.classCount === 1 ? 'clase' : 'clases'}`);
    }
  }
  return parts.join(' · ');
}
