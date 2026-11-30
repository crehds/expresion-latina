import { describe, expect, it } from 'vitest';
import { toSlug } from './slug';

describe('toSlug', () => {
  it.each([
    ['Salsa', 'salsa'],
    ['Urban Dance', 'urban-dance'],
    ['Mishel Fernández', 'mishel-fernandez'],
    ['  Ballet  ', 'ballet'],
    ['Sexy Style!!', 'sexy-style'],
    ['Ensayo   elenco', 'ensayo-elenco'],
    ['', ''],
  ])('turns %j into %j, as the workbook importer does', (name, slug) => {
    expect(toSlug(name)).toBe(slug);
  });

  it('only produces ids the catalog tables accept', () => {
    expect(toSlug('Kizomba & Semba 2027')).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});
