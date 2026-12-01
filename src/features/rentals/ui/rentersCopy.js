/** Wording the renters page adds to the app's own (rentalsAdminCopy.js). */

export const rentersSummary = (count) => (count === 1 ? '1 arrendatario' : `${count} arrendatarios`);
export const NO_PHONE = 'Sin teléfono';
export const NO_EMAIL = 'Sin correo';
export const WHO_GROUP = 'Quién es';
export const CONTACT_GROUP = 'Cómo contactarlo';
export const REMEMBER_GROUP = 'Para recordar';

/** The first letters of the first two words of a name. */
export const initialsOf = (name) => name.trim().split(/\s+/).slice(0, 2)
  .map((word) => word[0])
  .join('')
  .toUpperCase();
