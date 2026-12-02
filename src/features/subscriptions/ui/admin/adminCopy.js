/**
 * The words and small rules of Inscripciones and Paquetes (odd/tasks/business-model-d3-people S6,
 * S8, S13), as the delivery 3 mockups write them. Shared labels live in `../subscriptionsCopy`.
 */
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { PLAN_LABEL } from '../subscriptionsCopy';

export const SUBSCRIPTIONS_TITLE = 'Inscripciones';
export const SUBSCRIPTIONS_DESCRIPTION = 'Solicitudes que las personas hacen desde la web. Una pendiente no da lugar en la lista de la clase.';
export const LOADING = 'Cargando…';
export const LOAD_ERROR = 'No pudimos cargar los datos. Inténtalo de nuevo.';

export const FILTERS = [
  {
    value: 'pending', label: 'Pendientes', title: 'Inscripciones pendientes', empty: 'No hay inscripciones pendientes. Cuando alguien se inscriba desde la web, su solicitud aparecerá aquí.',
  },
  {
    value: 'confirmed', label: 'Confirmadas', title: 'Inscripciones confirmadas', empty: 'No hay inscripciones confirmadas.',
  },
  {
    value: 'rejected', label: 'Rechazadas', title: 'Inscripciones rechazadas', empty: 'No hay inscripciones rechazadas.',
  },
  {
    value: 'expired', label: 'Vencidas', title: 'Inscripciones vencidas', empty: 'No hay inscripciones vencidas.',
  },
];
export const FILTER_LEGEND = 'Estado de las inscripciones';

export const COLUMNS = {
  who: 'Quién', asked: 'Qué pidió', price: 'Precio', since: 'Desde', state: 'Estado', actions: 'Acciones',
};
export const CONFIRM = 'Confirmar';
export const REJECT = 'Rechazar';
export const CANCEL = 'Cancelar';
export const CONFIRM_TITLE = 'Confirmar inscripción';
export const REJECT_TITLE = 'Rechazar inscripción';
export const PAYMENT_TITLE = 'Pago';
export const PLAN_HINT = 'Pidió el ciclo completo. Puedes ajustar el plan antes de confirmar.';
export const AMOUNT_HINT = 'Si ajustas el plan, escribe el monto que acordaste.';
export const REASON_LABEL = 'Motivo';
export const REASON_HINT = 'Opcional. La persona verá el motivo en Mi cuenta.';
export const REASON_TOO_LONG = 'Escribe un motivo de hasta 500 caracteres.';
export const ONLY_PERSON = 'Solo las inscripciones de';
export const DELETED_PERSON = 'Persona eliminada';
export const ALL_PEOPLE = 'Ver todas';
export const EXPIRED_TEXT = 'El ciclo terminó sin confirmación';
export const NO_PRICE = 'Sin precio';

export const PAYMENT_ERRORS = {
  amount: 'Escribe un monto mayor que cero.',
  method: 'Elige el medio de pago.',
  paidOn: 'Elige la fecha del pago.',
};
export const PLAN_ERROR = 'Elige la primera clase y escribe cuántas clases son.';

const MESSAGES = new Map([
  [RESULT_CODES.EXPIRED, 'Esta solicitud venció: el ciclo ya terminó y no se puede confirmar.'],
  [RESULT_CODES.NOT_FOUND, 'No encontramos esa solicitud. Puede que otra persona la haya cambiado. Recarga la página.'],
  [RESULT_CODES.FORBIDDEN, 'No tienes permiso para esta acción o tu sesión venció. Vuelve a ingresar.'],
  [RESULT_CODES.NETWORK, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
  [RESULT_CODES.INVALID, 'Revisa los datos: alguno no es válido. Si es una solicitud, puede que ya no esté pendiente.'],
  [RESULT_CODES.IN_USE, 'Tiene suscripciones: no se puede eliminar.'],
  [RESULT_CODES.DUPLICATE, 'Ya existe un registro igual. Recarga la página.'],
]);
export const errorMessage = (code) => MESSAGES.get(code) ?? 'No pudimos guardar los cambios. Inténtalo de nuevo.';

export const classesLabel = (count) => (count === 1 ? '1 clase' : `${count} clases`);

/** "Completo · 9 clases, diciembre" or "Parcial · 4 clases, diciembre". */
export const planSummary = ({ partial, count, month }) => `${partial ? PLAN_LABEL.partial : PLAN_LABEL.full} · ${classesLabel(count)}, ${month}`;

const money = (value) => Number(String(value).replace(',', '.'));

/** The payment confirming asks for, every error at once (S13). */
export function paymentErrors({ amount, method, paidOn }) {
  const found = {};
  if (!(money(amount) > 0)) found.amount = PAYMENT_ERRORS.amount;
  if (!method) found.method = PAYMENT_ERRORS.method;
  if (!paidOn) found.paidOn = PAYMENT_ERRORS.paidOn;
  return found;
}

/** A partial plan needs its first class and a count of at least one. */
export const planInvalid = ({ kind, firstClass, classCount }) => kind === 'partial'
  && (!firstClass || !(Number(classCount) >= 1) || !Number.isInteger(Number(classCount)));

export const PACKAGES_TITLE = 'Paquetes';
export const PACKAGES_HINT = 'Si acuerdas con un alumno una combinación distinta, la registras desde la ficha de la persona como «Paquete personalizado». No aparece en esta lista.';
export const NEW_PACKAGE = 'Nuevo paquete';
export const EDIT_PACKAGE = 'Editar paquete';
export const EDIT = 'Editar';
export const DELETE = 'Eliminar';
export const SAVE_NEW = 'Crear paquete';
export const SAVE_EDIT = 'Guardar cambios';
export const NO_PACKAGES = 'Todavía no hay paquetes. Crea el primero con «Nuevo paquete».';
export const PACKAGE_COLUMNS = {
  name: 'Paquete', courses: 'Cursos', price: 'Precio al mes', subscriptions: 'Suscripciones', actions: 'Acciones',
};
export const PACKAGE_FIELDS = {
  name: 'Nombre', courses: 'Cursos (elige dos o más)', price: 'Precio al mes (S/)',
};
export const PRICE_HINT = 'Todos sus cursos en plan completo, por mes.';
export const PACKAGE_ERRORS = {
  name: 'Escribe el nombre del paquete.',
  courses: 'Elige al menos dos cursos.',
  price: 'Escribe un precio mayor que cero.',
};
export const NO_CHOSEN = 'Todavía no elegiste cursos.';

export const packagesSummary = (count) => `${count === 1 ? '1 paquete' : `${count} paquetes`
}. Cada uno junta varios cursos en plan completo por un precio al mes.`;
export const separately = (total) => `Por separado: S/ ${total.toFixed(2)}`;
export const chosenLine = (count, total) => `${count} ${count === 1 ? 'curso elegido' : 'cursos elegidos'} · ${separately(total)}`;
export const subscriptionsCount = (count) => (count === 0
  ? 'Sin suscripciones'
  : `${count} ${count === 1 ? 'suscripción activa' : 'suscripciones activas'}`);
export const confirmDeletePackage = (name) => `¿Eliminar el paquete ${name}?`;

/** The package form's errors, every one at once (S13). */
export function packageErrors({ name, courseIds, price }) {
  const found = {};
  if (!name.trim()) found.name = PACKAGE_ERRORS.name;
  if (courseIds.length < 2) found.courses = PACKAGE_ERRORS.courses;
  if (!(money(price) > 0)) found.price = PACKAGE_ERRORS.price;
  return found;
}
