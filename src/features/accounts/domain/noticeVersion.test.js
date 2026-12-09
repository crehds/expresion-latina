import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CURRENT_NOTICE_VERSION,
  clearPendingConsentVersion,
  readPendingConsentVersion,
  storePendingConsentVersion,
} from './noticeVersion';

const MIGRATIONS = path.resolve(__dirname, '../../../../supabase/migrations');
const SEED = path.resolve(__dirname, '../../../../supabase/seed.sql');

// Every version a migration seeds, in the order the migrations apply.
const seededVersions = () => readdirSync(MIGRATIONS)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .flatMap((file) => [...readFileSync(path.join(MIGRATIONS, file), 'utf8')
    .matchAll(/insert into public\.privacy_notice_versions \(version\) values \('([^']+)'\)/g)]
    .map((match) => match[1]));

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe('CURRENT_NOTICE_VERSION', () => {
  it('is a version the database accepts: the newest one the migrations seed', () => {
    const seeded = seededVersions();

    expect(seeded.length).toBeGreaterThan(0);
    expect(CURRENT_NOTICE_VERSION).toBe(seeded.at(-1));
  });

  it('sorts after every older version, so the consent gate asks for it again', () => {
    seededVersions().slice(0, -1).forEach((older) => {
      expect(older < CURRENT_NOTICE_VERSION).toBe(true);
    });
  });
});

describe('the local seed', () => {
  it('gives its accounts the newest version in the table, never a fixed one that goes stale', () => {
    const seed = readFileSync(SEED, 'utf8');

    expect(seed).not.toMatch(/consent_version['"]?\s*[:,]\s*['"]\d{4}-\d{2}-\d{2}/);
    // Every account the seed creates reads the newest version, however many accounts there are.
    const accounts = seed.match(/'consent_version'/g) ?? [];
    const newest = seed.match(/'consent_version', \(select max\(version\) from public\.privacy_notice_versions\)/g) ?? [];
    expect(accounts.length).toBeGreaterThan(0);
    expect(newest).toHaveLength(accounts.length);
  });
});

describe('the pending consent storage', () => {
  it('reads nothing before anything is stored', () => {
    expect(readPendingConsentVersion()).toBeNull();
  });

  it('stores the accepted version and reads it back', () => {
    storePendingConsentVersion(CURRENT_NOTICE_VERSION);

    expect(readPendingConsentVersion()).toBe(CURRENT_NOTICE_VERSION);
  });

  it('clears the stored version', () => {
    storePendingConsentVersion(CURRENT_NOTICE_VERSION);

    clearPendingConsentVersion();

    expect(readPendingConsentVersion()).toBeNull();
  });

  it('keeps the version in one fixed sessionStorage key', () => {
    storePendingConsentVersion('2026-01-01');

    expect(window.sessionStorage.length).toBe(1);
    expect(window.localStorage.length).toBe(0);
  });

  describe('when the storage is blocked', () => {
    const block = (method) => vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error('storage is blocked');
    });

    it('reads as nothing stored', () => {
      block('getItem');

      expect(readPendingConsentVersion()).toBeNull();
    });

    it('does not throw when storing', () => {
      block('setItem');

      expect(() => storePendingConsentVersion('2026-01-01')).not.toThrow();
    });

    it('does not throw when clearing', () => {
      block('removeItem');

      expect(() => clearPendingConsentVersion()).not.toThrow();
    });
  });
});
