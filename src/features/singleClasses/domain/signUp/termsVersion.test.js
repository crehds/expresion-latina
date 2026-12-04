import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { CURRENT_TERMS_VERSION } from '../../../accounts/domain/termsVersion';

const MIGRATIONS = path.resolve(__dirname, '../../../../../supabase/migrations');

describe('CURRENT_TERMS_VERSION', () => {
  it('is a version the database accepts: the newest one the migrations seed', () => {
    const seeded = readdirSync(MIGRATIONS)
      .filter((file) => file.endsWith('.sql'))
      .sort()
      .flatMap((file) => [...readFileSync(path.join(MIGRATIONS, file), 'utf8')
        .matchAll(/insert into public\.terms_versions \(version\) values \('([^']+)'\)/g)]
        .map((match) => match[1]));

    expect(seeded.length).toBeGreaterThan(0);
    expect(CURRENT_TERMS_VERSION).toBe(seeded.at(-1));
  });
});
