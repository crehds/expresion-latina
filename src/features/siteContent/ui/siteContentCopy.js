/**
 * The Spanish copy of the screens that edit the site's content
 * (odd/tasks/site-content-db S5): the mockups' words, and the forms' refusals.
 * Every message is fixed text.
 */
import { RESULT_CODES } from '../../../shared/backend/resultCodes';

export const SAVE = 'Guardar cambios';
export const SAVE_ERROR = 'No pudimos guardar el cambio. Inténtalo de nuevo.';
export const NOT_FOUND = 'No encontramos esos datos. Puede que otra persona los haya cambiado o que tu sesión haya vencido. Recarga la página.';
export const saveErrorMessage = (code) => (
  code === RESULT_CODES.NOT_FOUND ? NOT_FOUND : SAVE_ERROR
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
