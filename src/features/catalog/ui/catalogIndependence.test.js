import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CATALOG = join(__dirname, '..');

const sourcesUnder = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  if (statSync(path).isDirectory()) return sourcesUnder(path);
  return /\.(js|jsx)$/.test(name) && name !== 'catalogIndependence.test.js' ? [path] : [];
});

describe('the catalog feature (S8: the academy apart from the rentals)', () => {
  it('imports nothing from the rentals feature', () => {
    const offenders = sourcesUnder(CATALOG).filter((file) => /from\s+['"][^'"]*rentals\//.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
