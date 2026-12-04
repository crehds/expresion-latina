/**
 * The id a new genre or teacher gets from its name: the same rule as the
 * workbook importer (scripts/data/build-academy.mjs toSlug), so ids created in
 * the admin panel look like the ones the workbook produced, and the catalog
 * tables' slug CHECK accepts them.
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
