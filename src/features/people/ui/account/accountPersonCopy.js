/** Words of the member's phone and marketing box in Mi cuenta (delivery 3 mockups). */
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { authErrorMessage } from '../../../accounts/ui/authCopy';

export const NO_CONTACT = 'Todavía no tienes datos de contacto.';
export const PHONE_LABEL = 'Teléfono';
export const PHONE_HINT = 'Para avisarte por WhatsApp. Peruano (+51) o con + y el código de tu país.';
export const SAVE_PHONE = 'Guardar teléfono';
export const REMOVE_PHONE = 'Quitar teléfono';
export const PHONE_SAVED = 'Guardamos tu teléfono.';
export const PHONE_REMOVED = 'Quitamos tu teléfono.';
export const MARKETING_TEXT = 'Quiero recibir novedades y promociones de la academia por WhatsApp o correo.';
export const MARKETING_WITHDRAWN = 'Retiraste tu autorización. Ya no recibirás novedades ni promociones.';
export const AUTHORIZE = 'Autorizar';
export const AUTHORIZE_AGAIN = 'Autorizar de nuevo';
export const WITHDRAW = 'Retirar';
export const grantedLine = (date) => `Lo aceptaste el ${date}.`;

export const PHONE_ERRORS = new Map([
  [RESULT_CODES.INVALID, 'Escribe un teléfono de Perú (+51) o con + y el código de tu país.'],
]);
export const phoneErrorMessage = (code) => PHONE_ERRORS.get(code) ?? authErrorMessage(code);
export const marketingErrorMessage = authErrorMessage;
