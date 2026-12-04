/** The Spanish copy of the admin's Personas page (S2, S3, S13). Every message is fixed text. */

const SAVE_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';
const OWN = {
  FORBIDDEN: 'No tienes permiso para hacer este cambio.',
  NETWORK: 'No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.',
  NOT_FOUND: 'No encontramos a esa persona. Puede que otra persona la haya cambiado. Recarga la página.',
  INVALID: 'Revisa los datos: alguno no es válido.',
  DUPLICATE: 'Esa persona ya tiene una cuenta.',
  OVERLAP: 'No se pueden vincular todavía: las dos tienen una inscripción pendiente o confirmada a la misma clase suelta o al mismo ciclo. Rechaza una de las dos inscripciones y vuelve a intentarlo.',
};
export const errorMessage = (code) => OWN[code] ?? SAVE_ERROR;

export const TITLE = 'Personas';
export const DESCRIPTION = 'Con cuenta y sin cuenta, en un solo lugar.';
export const peopleCount = (n) => `${n} ${n === 1 ? 'persona' : 'personas'}`;
export const CAPTION = 'Personas del directorio';
export const SEARCH_LABEL = 'Buscar por nombre, correo o teléfono';
export const LOADING = 'Cargando…';
export const LOAD_ERROR = 'No pudimos cargar las personas. Inténtalo de nuevo.';
export const NONE = 'No hay personas que coincidan.';

export const PERSON_HEADER = 'Persona';
export const CONTACT_HEADER = 'Contacto';
export const ACCOUNT_HEADER = 'Cuenta';
export const NOW_HEADER = 'Ahora tiene';
export const ACTIONS_HEADER = 'Acciones';
export const WITH_ACCOUNT = 'Con cuenta';
export const WITHOUT_ACCOUNT = 'Sin cuenta';
export const PASS_ACTIVE = 'Membresía vigente';
export const NOTHING_ACTIVE = 'Sin suscripción ni membresía';
export const NO_CONTACT = 'Sin contacto';
export const POSSIBLE_DUPLICATE = 'Posible duplicado';
export const REVIEW = 'Revisar';
export const reviewLabel = (name) => `Revisar el posible duplicado de ${name}`;

export const NEW = 'Nueva persona';
export const EDIT = 'Editar';
export const DELETE = 'Eliminar';
export const CANCEL = 'Cancelar';
export const SAVE = 'Guardar persona';
export const REQUIRED_HINT = 'Solo el nombre y el apellido son obligatorios.';
export const editTitle = (name) => `Editar ${name}`;
export const confirmDelete = (name) => `¿Eliminar a ${name}? Sus pagos se conservan sin su nombre.`;
export const ACCOUNT_HINT = 'Esta persona tiene cuenta: su nombre y su correo los cambia ella.';

export const FIRST_NAME = 'Nombre';
export const LAST_NAME = 'Apellido';
export const PHONE = 'Teléfono';
export const DNI = 'DNI';
export const EMAIL = 'Correo';
export const OPTIONAL = '(opcional)';
export const REQUIRED = '(obligatorio)';
export const FIRST_NAME_ERROR = 'Escribe el nombre.';
export const LAST_NAME_ERROR = 'Escribe el apellido.';
export const PHONE_ERROR = 'Escribe un teléfono válido.';
export const DNI_ERROR = 'El DNI debe tener 8 números.';
export const EMAIL_ERROR = 'Escribe un correo válido.';

export const MARKETING_LABEL = 'Acepta recibir novedades y promociones de la academia por WhatsApp o correo.';
export const MARKETING_HINT = 'Opcional. Marca esta casilla solo si la persona está de acuerdo. Sus datos se usarán para campañas de la academia y puede retirar su autorización cuando quiera. Se guardan la fecha y quién la marcó.';

export const DUPLICATE_TITLE = 'Posible duplicado';
/** Names the field that matches: "este teléfono", "este correo" or both. */
export const duplicateText = (duplicates) => {
  const fields = [];
  if (duplicates.some((d) => d.phoneMatches)) fields.push('este teléfono');
  if (duplicates.some((d) => d.emailMatches)) fields.push('este correo');
  return `Ya existe una persona con ${fields.join(' y ') || 'este dato'}. Puedes guardar igual si no es la misma.`;
};
export const seeFile = (name) => `Ver la ficha de ${name}`;

export const MATCH_TITLE = 'Posible coincidencia';
export const matchButton = (name) => `Posible coincidencia: vincular ${name}`;
export const MATCH_TEXT = 'Esta cuenta tiene el mismo correo confirmado. Vincula solo si es la misma persona: la ficha queda unida a la cuenta.';
export const NO_MATCHES = 'Ya no hay coincidencias para esta persona.';
export const linkTo = (name) => `Vincular con ${name}`;
export const confirmLink = (person, account) => `¿Vincular la ficha de ${person} con la cuenta de ${account}?`;

export const SEARCH = 'Buscar';
export const SEE_HEADER = 'Ver';
export const see = (name) => `Ver a ${name}`;
