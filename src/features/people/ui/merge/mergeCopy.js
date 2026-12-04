/**
 * The words of the page that joins two people (odd/tasks/business-model-d5-single-classes S3,
 * S11), as the Personas-Unir mockup writes them. Marked "new" where the mockup has no text.
 */
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';

export const TITLE = 'Unir personas';
export const DESCRIPTION = 'Una inscripción sin cuenta parece de alguien que ya existe. Nada se une solo: lo decides tú.';
export const LOADING = 'Cargando…';
export const LOAD_ERROR = 'No pudimos cargar las personas. Inténtalo de nuevo.';
export const NOT_FOUND = 'No encontramos a esa persona.';
// New copy: the mockup does not draw a person with no other record.
export const NO_OTHER = 'No encontramos otra persona con el mismo correo o teléfono. Quizás ya se unieron o cambiaron sus datos.';
export const PICK_LEGEND = 'Elige con quién unirla';

export const WHY = 'Por qué coinciden';
export const sameEmail = (email) => `Mismo correo: ${email}`;
export const samePhone = (phone) => `Mismo teléfono: ${phone}`;

export const KEEPS = 'Se queda';
export const JOINS = 'Se une a ella';
export const OTHER = 'La otra persona';
export const WITH_ACCOUNT = 'Con cuenta';
export const WITHOUT_ACCOUNT = 'Sin cuenta';
export const EMAIL = 'Correo';
export const PHONE = 'Teléfono';
export const NO_PHONE = 'Sin teléfono';
export const NO_EMAIL = 'Sin correo';
export const HAS = 'Tiene';
export const SIGNED_UP_TO = 'Se inscribió a';
// New copy: a person with nothing pending or confirmed.
export const NOTHING = 'Sin inscripciones';
export const KEPT_NOTE = 'Esta ficha se conserva, con su cuenta.';
export const KEPT_GUEST_NOTE = 'Esta ficha se conserva.';
export const DISAPPEARS_NOTE = 'Esta ficha desaparece al unir.';
export const OWN_ACCOUNT = 'No se puede unir: tiene su propia cuenta.';

export const TWO_ACCOUNTS = 'No se pueden unir dos personas que ya tienen cuenta.';
export const TWO_ACCOUNTS_HINT = 'Cada una conserva la suya. Solo se une una inscripción sin cuenta con una persona que sí la tiene.';

export const EFFECTS_TITLE = 'Qué pasa al unir';
export const keptAccount = (name) => `Se queda la persona con cuenta: ${name}.`;
// New copy: the mockup draws only the case where one of the two has an account.
export const keptGuest = (name) => `Se queda la ficha existente: ${name}.`;
// The mockup says "la inscripción al Taller…"; "a «…»" reads right for any name.
export const movesSignUps = (names) => (names.length === 1
  ? `La inscripción a «${names[0]}» pasa a su ficha, con su estado y su pago.`
  : `Las inscripciones a ${names.map((n) => `«${n}»`).join(', ')} pasan a su ficha, con su estado y su pago.`);
export const KEEPS_DATA = 'Su correo y su teléfono no cambian. Si la otra ficha tuviera un dato que ella no tiene, se lo suma.';
export const DROPPED_GONE = 'La ficha sin cuenta desaparece.';

export const MERGE = 'Unir';
export const CANCEL = 'Cancelar';
export const BACK = 'Volver';
export const CLOSE = 'Cerrar';
export const CONFIRM_HINT = 'Se pide confirmar antes de unir. No se puede deshacer.';
export const confirmTitle = (drop, keep) => `¿Unir a ${drop} con ${keep}?`;
export const confirmBody = (names, keep) => `${names.length === 0
  ? 'Los datos de la ficha sin cuenta pasan'
  : `${names.length === 1 ? 'La inscripción' : 'Las inscripciones'} a ${names.map((n) => `«${n}»`).join(', ')} ${names.length === 1 ? 'pasa' : 'pasan'}`
} a la ficha de ${keep} y la ficha sin cuenta desaparece.`;
export const CANNOT_UNDO = 'No se puede deshacer.';
export const CONFIRM_YES = 'Sí, unir';

// New copy: the database refuses when both people hold a live sign-up to the same class or cycle.
export const BOTH_SIGNED_UP = 'No se pueden unir todavía: las dos personas tienen una inscripción pendiente o confirmada a la misma clase o ciclo. Rechaza una de las dos inscripciones y vuelve a intentarlo.';
const FAILED = 'No pudimos unir a las personas. Inténtalo de nuevo.';
const ERRORS = new Map([
  [RESULT_CODES.INVALID, OWN_ACCOUNT],
  [RESULT_CODES.DUPLICATE, BOTH_SIGNED_UP],
  [RESULT_CODES.NOT_FOUND, 'No encontramos a una de las dos personas. Puede que otra persona la haya cambiado. Recarga la página.'],
  [RESULT_CODES.FORBIDDEN, 'No tienes permiso para esta acción o tu sesión venció. Vuelve a ingresar.'],
  [RESULT_CODES.NETWORK, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
]);
export const errorMessage = (code) => ERRORS.get(code) ?? FAILED;
