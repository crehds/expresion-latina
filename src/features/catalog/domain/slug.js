/**
 * The id a new genre or teacher gets from its name, as the catalog tables' slug
 * CHECK accepts it.
 *
 * @param {string} name
 * @returns {string} '' when the name has no letters or digits
 */
export function toSlug(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default toSlug;
