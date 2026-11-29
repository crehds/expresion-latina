/** The Spanish copy of the holidays screen. Every message is fixed text. */
export const HOLIDAYS_TITLE = 'Feriados';
export const LOADING = 'Cargando feriados…';
export const LOAD_ERROR = 'No pudimos cargar los feriados. Inténtalo de nuevo.';
export const RETRY = 'Reintentar';
export const NO_HOLIDAYS = 'Todavía no hay feriados.';
export const SAVE_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';
export const NOT_FOUND = 'No encontramos ese registro. Puede que otra persona lo haya cambiado o que tu sesión haya vencido. Recarga la página.';
export const saveErrorMessage = (code) => (code === 'NOT_FOUND' ? NOT_FOUND : SAVE_ERROR);

export const NEW_TITLE = 'Nuevo feriado';
export const EDIT_TITLE = 'Editar feriado';
export const DAY_LABEL = 'Fecha';
export const NAME_LABEL = 'Nombre';
export const ADD = 'Agregar feriado';
export const SAVE = 'Guardar cambios';
export const CANCEL = 'Cancelar';
export const EDIT = 'Renombrar';
export const DELETE = 'Eliminar';
export const confirmDelete = (name) => `¿Eliminar el feriado ${name}?`;

export const DAY_INVALID = 'Elige una fecha válida.';
export const DAY_TAKEN = 'Ese día ya está en la lista.';
export const NAME_REQUIRED = 'Escribe el nombre del feriado.';
export const NAME_TOO_LONG = 'El nombre admite hasta 120 caracteres.';

export const CAPTION = 'Lista de feriados';
export const ACTIONS_HEADER = 'Acciones';
export const DAY_HEADER = 'Fecha';
export const NAME_HEADER = 'Nombre';
