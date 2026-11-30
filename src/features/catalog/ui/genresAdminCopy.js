/** The Spanish copy of the genres screen. Every message is fixed text. */
export const GENRES_TITLE = 'Géneros';
export const LOADING = 'Cargando géneros…';
export const LOAD_ERROR = 'No pudimos cargar los géneros. Inténtalo de nuevo.';
export const RETRY = 'Reintentar';
export const NO_GENRES = 'Todavía no hay géneros.';
export const SAVE_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';
export const NOT_FOUND = 'No encontramos ese registro. Puede que otra persona lo haya cambiado o que tu sesión haya vencido. Recarga la página.';
export const saveErrorMessage = (code) => (code === 'NOT_FOUND' ? NOT_FOUND : SAVE_ERROR);

export const NEW_TITLE = 'Nuevo género';
export const EDIT_TITLE = 'Editar género';
export const NAME_LABEL = 'Nombre';
export const KIND_LABEL = 'Tipo';
export const DESCRIPTION_LABEL = 'Descripción';
export const COLOR_LABEL = 'Color de acento (opcional)';
export const COLOR_PICKER = 'Elegir color';
export const POSITION_LABEL = 'Posición';
export const CREATE = 'Crear género';
export const SAVE = 'Guardar cambios';
export const CANCEL = 'Cancelar';
export const EDIT = 'Editar';
export const DELETE = 'Eliminar';
export const confirmDelete = (name) => `¿Eliminar el género ${name}?`;

export const KIND_NAMES = { class: 'Clase', rehearsal: 'Ensayo' };

export const NAME_REQUIRED = 'Escribe el nombre del género.';
export const NAME_TOO_LONG = 'El nombre admite hasta 120 caracteres.';
export const NAME_NO_ID = 'El nombre debe tener al menos una letra o un número.';
export const NAME_TAKEN = 'Ya existe un género con ese nombre.';
export const DESCRIPTION_TOO_LONG = 'La descripción admite hasta 2000 caracteres.';
export const COLOR_TOO_LONG = 'El color admite hasta 32 caracteres.';
export const POSITION_INVALID = 'La posición debe ser un número entero de 0 en adelante.';
export const IN_USE = 'No se puede eliminar: hay cursos que usan este género.';

export const CAPTION = 'Lista de géneros';
export const ACTIONS_HEADER = 'Acciones';
export const POSITION_HEADER = 'Posición';
export const COURSES_HEADER = 'Cursos';
export const KIND_HEADER = 'Tipo';
export const NAME_HEADER = 'Nombre';
