/**
 * The Spanish copy of the Novedades screen (odd/tasks/news-admin S2 S3): the
 * mockups' words, and the form's refusals. Every message is fixed text.
 */
import { RESULT_CODES, isLostAnswer } from '../../../shared/backend/resultCodes';
import { newsDates } from '../domain/newsDates';

export const TITLE = 'Novedades';
export const LEAD = 'La página de inicio muestra las novedades visibles. Si no hay ninguna, la sección Novedades no aparece.';
// The phone's top bar has room for a short line; the lead goes under it.
export const PHONE_SUBTITLE = 'Las visibles salen en el inicio';
export const NEW = 'Nueva novedad';
export const LOADING = 'Cargando novedades…';
export const LOAD_ERROR = 'No pudimos cargar las novedades. Inténtalo de nuevo.';

export const VIEW_LEGEND = 'Mostrar';
export const VIEWS = [
  { value: 'active', label: 'Visibles y programadas' },
  { value: 'expired', label: 'Vencidas' },
];
export const LIST_LABEL = 'Lista de novedades';
export const EMPTY = {
  active: 'No hay novedades visibles ni programadas. La sección Novedades no aparece en la página de inicio.',
  expired: 'No hay novedades vencidas.',
};
export const STATUS = { visible: 'Visible', scheduled: 'Programada', expired: 'Vencida' };

export const EDIT = 'Editar';
export const DELETE = 'Eliminar';
export const NO_DESCRIPTION = 'Sin descripción';
// A poster without a description goes by its dates.
const nameOf = (news) => news.description ?? newsDates(news);
export const editLabel = (news) => `Editar la novedad: ${nameOf(news)}`;
export const deleteLabel = (news) => `Eliminar la novedad: ${nameOf(news)}`;
export const confirmDelete = (news) => `¿Eliminar la novedad "${nameOf(news)}"? También se borra su afiche.`;

export const EDIT_TITLE = 'Editar novedad';
export const POSTER_LABEL = 'Afiche';
export const CURRENT_POSTER = 'Afiche actual. Sube otro si quieres cambiarlo.';
export const DROP = 'Arrastra el afiche aquí o elige un archivo';
export const DESCRIPTION_LABEL = 'Descripción del afiche (opcional)';
export const DESCRIPTION_HINT = 'Para las personas que no pueden ver la imagen: cuenta qué dice el afiche.';
export const FROM_LABEL = 'Mostrar desde';
export const UNTIL_LABEL = 'Mostrar hasta (opcional)';
export const CREATE = 'Crear novedad';
export const SAVE = 'Guardar cambios';
export const CANCEL = 'Cancelar';

export const POSTER_REQUIRED = 'Elige el afiche.';
export const POSTER_TYPE = 'El afiche tiene que ser una imagen JPG, PNG o WebP.';
export const POSTER_TOO_BIG = 'El afiche pesa más de 5 MB. Elige uno más liviano.';
export const DESCRIPTION_TOO_LONG = 'La descripción admite hasta 500 caracteres.';

export const SAVE_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';
export const NOT_FOUND = 'No encontramos esa novedad. Puede que otra persona la haya cambiado o que tu sesión haya vencido. Recarga la página.';
export const saveErrorMessage = (code) => (
  code === RESULT_CODES.NOT_FOUND ? NOT_FOUND : SAVE_ERROR
);
// A lost answer (no connection, or a server error) may come after the poster was
// saved: a plain retry could publish it twice.
export const SAVE_UNCONFIRMED = 'No pudimos confirmar si se guardó. Revisa la lista antes de intentarlo de nuevo.';
export const formErrorMessage = (code) => (
  isLostAnswer(code) ? SAVE_UNCONFIRMED : saveErrorMessage(code)
);
