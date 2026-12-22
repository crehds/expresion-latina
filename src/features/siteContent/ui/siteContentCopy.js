/**
 * The Spanish copy of the screens that edit the site's content
 * (odd/tasks/site-content-db S5): the mockups' words, and the forms' refusals.
 * Every message is fixed text.
 */
import { RESULT_CODES, isLostAnswer } from '../../../shared/backend/resultCodes';

export const SAVE = 'Guardar cambios';
export const CANCEL = 'Cancelar';
export const EDIT = 'Editar';
export const DELETE = 'Eliminar';
export const POSITION_LABEL = 'Posición';
export const POSITION_INVALID = 'La posición debe ser un número entero de 0 en adelante.';
export const SAVE_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';
export const NOT_FOUND = 'No encontramos esos datos. Puede que otra persona los haya cambiado o que tu sesión haya vencido. Recarga la página.';
export const saveErrorMessage = (code) => (
  code === RESULT_CODES.NOT_FOUND ? NOT_FOUND : SAVE_ERROR
);
// A lost answer may come after the item was saved: a plain retry could add it twice.
export const SAVE_UNCONFIRMED = 'No pudimos confirmar si se guardó. Revisa la lista antes de intentarlo de nuevo.';
export const formErrorMessage = (code) => (
  isLostAnswer(code) ? SAVE_UNCONFIRMED : saveErrorMessage(code)
);

export const STUDIO = {
  TITLE: 'Datos del estudio',
  LEAD: 'Salen en el inicio, en Contacto y al pie del sitio. Lo que dejes vacío no se muestra.',
  PHONE_SUBTITLE: 'Dirección, contacto y redes',
  LOADING: 'Cargando los datos…',
  LOAD_ERROR: 'No pudimos cargar los datos. Inténtalo de nuevo.',
  SAVED: 'Cambios guardados. Ya se ven en el sitio.',
  ACADEMY: 'Academia',
  PLACE: 'Dirección',
  CONTACT: 'Contacto',
  NETWORKS: 'Redes',
  LABELS: {
    name: 'Nombre',
    address: 'Dirección',
    city: 'Ciudad',
    country: 'País',
    map: 'Mapa de Google',
    whatsapp: 'WhatsApp',
    email: 'Correo',
    facebook: 'Facebook',
    instagram: 'Instagram',
  },
  HINTS: {
    map: 'En Google Maps busca la academia y pulsa Compartir, Incorporar un mapa y Copiar HTML. Pega aquí lo que copiaste.',
    whatsapp: 'Con el código del país, por ejemplo +51.',
  },
  ERRORS: {
    name: 'Escribe el nombre de la academia.',
    whatsapp: 'Escribe el número con el código del país, por ejemplo +51 987 654 321.',
    email: 'Escribe un correo completo, por ejemplo hola@academia.com',
    facebook: 'El enlace tiene que ser de Facebook y empezar con https://',
    instagram: 'El enlace tiene que ser de Instagram y empezar con https://',
    map: 'Eso no es un mapa de Google para incorporar. Copia el HTML que da Google Maps.',
  },
};

export const VIDEOS = {
  TITLE: 'Videos',
  LEAD: 'Se ven en la página de cada género y en el perfil de cada profesor, ordenados por posición.',
  PHONE_SUBTITLE: 'De géneros y profesores',
  LOADING: 'Cargando los videos…',
  LOAD_ERROR: 'No pudimos cargar los videos. Inténtalo de nuevo.',
  LIST_LABEL: 'Lista de videos',
  EMPTY: 'Todavía no hay videos.',
  NEW: 'Nuevo video',
  CREATE: 'Agregar video',
  EDIT_TITLE: 'Editar video',
  editLabel: (video) => `Editar el video ${video.title}`,
  deleteLabel: (video) => `Eliminar el video ${video.title}`,
  confirmDelete: (video) => (
    `¿Eliminar el video "${video.title}"?${video.assetKey ? ' Es un archivo del sitio: no podrás volver a agregarlo desde aquí.' : ''}`
  ),
  SOURCES: { youtube: 'YouTube', file: 'Archivo del sitio' },
  ACADEMY: 'Toda la academia',
  genre: (name) => `Género: ${name}`,
  teacher: (name) => `Profesor: ${name}`,
  GENRE_GONE: 'No se muestra: su género ya no existe',
  TEACHER_GONE: 'No se muestra: su profesor ya no existe',
  TITLE_LABEL: 'Título',
  LINK_LABEL: 'Enlace de YouTube',
  LINK_HINT: 'Sube el video a YouTube y pega aquí su enlace. Si no quieres que salga en las búsquedas, súbelo como «No listado».',
  FILE_NOTE: 'Este video es un archivo del sitio. Para cambiarlo por otro, agrega uno de YouTube y elimina este.',
  PLACE_LABEL: 'Se muestra en',
  GENRES: 'Géneros',
  TEACHERS: 'Profesores',
  GENRE_GONE_OPTION: 'Un género que ya no existe',
  TEACHER_GONE_OPTION: 'Un profesor que ya no existe',
  PLACE_HINTS: {
    academy: 'Sale en los géneros que todavía no tienen videos propios.',
    genre: 'Sale en la página de este género.',
    teacher: 'Sale en el perfil de este profesor.',
    gone: 'No se muestra en ninguna página hasta que elijas otro lugar.',
  },
  TITLE_REQUIRED: 'Escribe el título.',
  LINK_INVALID: 'Pega el enlace de un video de YouTube, por ejemplo https://youtu.be/…',
};

export const REVIEWS = {
  TITLE: 'Reseñas',
  LEAD: 'Salen en el inicio, en Lo que dicen. Si no hay ninguna, esa sección no aparece.',
  PHONE_SUBTITLE: 'Opiniones de la gente',
  LOADING: 'Cargando las reseñas…',
  LOAD_ERROR: 'No pudimos cargar las reseñas. Inténtalo de nuevo.',
  LIST_LABEL: 'Lista de reseñas',
  EMPTY: 'Todavía no hay reseñas.',
  NEW: 'Nueva reseña',
  CREATE: 'Agregar reseña',
  EDIT_TITLE: 'Editar reseña',
  editLabel: (review) => `Editar la reseña de ${review.author}`,
  deleteLabel: (review) => `Eliminar la reseña de ${review.author}`,
  confirmDelete: (review) => `¿Eliminar la reseña de ${review.author}?`,
  AUTHOR_LABEL: 'Nombre',
  AUTHOR_HINT: 'Se publica tal como lo escribas. Usa solo opiniones de personas que estén de acuerdo.',
  TEXT_LABEL: 'Opinión',
  SOURCE_LABEL: 'Dónde la dejó (opcional)',
  SOURCE_EXAMPLE: 'Instagram',
  LINK_LABEL: 'Enlace a la opinión (opcional)',
  LINK_HINT: 'De Instagram, Facebook, Google o TikTok.',
  AUTHOR_REQUIRED: 'Escribe el nombre.',
  TEXT_REQUIRED: 'Escribe la opinión.',
  LINK_INVALID: 'El enlace tiene que ser de Instagram, Facebook, Google o TikTok y empezar con https://',
};
