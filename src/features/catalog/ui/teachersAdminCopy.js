/**
 * The Spanish copy of the teachers screen (S9). Every failure shows the fixed
 * message of its result code and nothing the backend said.
 */
import { RESULT_CODES } from '../../../shared/backend/resultCodes';

export const TITLE = 'Profesores';
export const LOADING = 'Cargando profesores…';
export const LOAD_ERROR = 'No pudimos cargar los profesores. Inténtalo de nuevo.';
export const RETRY = 'Reintentar';
export const NO_TEACHERS = 'Todavía no hay profesores.';
export const NEW_TEACHER = 'Nuevo profesor';
export const EDIT = 'Editar';
export const DELETE = 'Eliminar';
export const SAVE = 'Guardar cambios';
export const CREATE_AND_OPEN = 'Crear y abrir';
export const BACK = 'Volver a profesores';
export const DELETE_TEACHER = 'Eliminar profesor';
export const NOT_FOUND = 'No encontramos a este profesor.';
export const SAVING = 'Guardando…';
export const CANCEL = 'Cancelar';
export const REMOVE_ROW = 'Quitar';
export const ADD_ACHIEVEMENT = 'Agregar logro';

export const PHOTO_LABEL = 'Foto (opcional)';
export const CURRENT_PHOTO = 'Foto actual. Sube otra si quieres cambiarla.';
export const REMOVE_PHOTO = 'Quitar la foto';
export const DROP_PHOTO = 'Arrastra la foto aquí o elige un archivo';
export const PICK_PHOTO = 'Elige la foto en tu teléfono';
export const PHOTO_HINT = 'Se ve mejor cuadrada, con la cara al centro.';
export const PHOTO_UNREADABLE = 'No pudimos leer esa foto. Elige una imagen JPG, PNG o WebP.';

export const NAME_LABEL = 'Nombre';
export const SHORT_NAME_LABEL = 'Nombre corto';
export const BIO_LABEL = 'Biografía';
export const FACEBOOK_LABEL = 'Facebook';
export const INSTAGRAM_LABEL = 'Instagram';
export const TIKTOK_LABEL = 'TikTok';
export const BIRTH_DATE_LABEL = 'Nacimiento (año o fecha completa, AAAA o AAAA-MM-DD)';
export const ACHIEVEMENTS_LABEL = 'Logros';
export const ACHIEVEMENT_TITLE_LABEL = 'Logro';
export const ACHIEVEMENT_YEAR_LABEL = 'Año (opcional)';
export const GENRES_LABEL = 'Géneros';
export const GENRES_HINT = 'El orden en que los eliges es el orden en que se muestran.';
export const PROFILE_SECTION = 'Perfil';
export const DATA_SECTION = 'Datos';
export const NETWORKS_SECTION = 'Redes';
export const ACCOUNT_SECTION = 'Cuenta';
export const COURSES_COUNT = 'Cursos';
export const AGE_LABEL = 'Edad';
export const NO_GENRES = 'Sin géneros';
export const SAVED = 'Cambios guardados.';

export const NAME_INVALID = 'Escribe un nombre de hasta 120 caracteres con letras o números.';
export const NAME_DUPLICATE = 'Ya existe un profesor con ese nombre.';
export const SHORT_NAME_INVALID = 'Escribe un nombre corto de hasta 60 caracteres.';
export const BIO_TOO_LONG = 'La biografía admite hasta 4000 caracteres.';
export const URL_INVALID = 'Escribe un enlace completo que empiece con http:// o https:// (hasta 500 caracteres).';
export const BIRTH_DATE_INVALID = 'Escribe un año (1990) o una fecha válida (1990-05-01).';
export const ACHIEVEMENT_INVALID = 'Cada logro necesita un título; el año, si lo escribes, debe tener 4 dígitos.';

export const IN_USE = 'No se puede eliminar: este profesor tiene cursos, clases o pagos registrados. Si son cursos, cámbialos de profesor primero.';

export const NO_ACCOUNT = 'Sin cuenta vinculada';
export const LINKED_ACCOUNT = 'Cuenta vinculada';
export const UNKNOWN_ACCOUNT = 'Cuenta vinculada (ya no aparece en el directorio de miembros)';
export const UNLINK = 'Desvincular';
export const LINK_SEARCH_LABEL = 'Buscar cuenta por nombre o correo';
export const LINK_SEARCH_BUTTON = 'Buscar';
export const LINK_BUTTON = 'Vincular';
export const NO_MATCHES = 'No encontramos miembros con esa búsqueda.';
export const ALREADY_LINKED = 'Esa cuenta ya está vinculada a otro profesor.';
export const LINK_FORBIDDEN = 'No se pudo vincular: la cuenta debe haber aceptado el aviso de privacidad y confirmado su correo.';

const FALLBACK = 'No pudimos guardar los cambios. Inténtalo de nuevo.';

// A Map, so that an inherited name such as "constructor" is never a code.
const SAVE_ERRORS = new Map([
  [RESULT_CODES.NETWORK, 'No hay conexión. Revisa tu internet e inténtalo de nuevo.'],
  [RESULT_CODES.FORBIDDEN, 'No tienes permiso para esto o tu sesión venció. Vuelve a ingresar.'],
  [RESULT_CODES.NOT_FOUND, 'El profesor ya no existe. Actualiza la lista.'],
  [RESULT_CODES.INVALID, 'Algún dato no es válido. Revisa el formulario.'],
  [RESULT_CODES.IN_USE, IN_USE],
]);

export const saveErrorMessage = (code) => SAVE_ERRORS.get(code) ?? FALLBACK;

export const CAPTION = 'Lista de profesores';
export const ACTIONS_HEADER = 'Acciones';
export const ACCOUNT_HEADER = 'Cuenta vinculada';
export const YES = 'Sí';
export const NO = 'No';
