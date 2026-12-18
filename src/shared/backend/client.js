/**
 * Lazy Supabase client and the kill switch (Design: D10, D12).
 *
 * The site works without a backend. The feature is on only when both build-time
 * variables are present, so removing them and redeploying turns it off. Nothing
 * here runs at import time: `@supabase/supabase-js` is loaded by a dynamic
 * `import()` inside `getSupabaseClient`, so a visitor of a build with the
 * feature off (or one who never touches an account page) never downloads it.
 *
 * The variables are read at call time, not captured in a constant, so tests can
 * change them with `vi.stubEnv`.
 */
import { BackendNotConfiguredError, BackendRequestError } from './errors';

// How long a plain public request (Auth settings, catalog rows) may take before it is aborted.
const PUBLIC_REQUEST_TIMEOUT_MS = 5000;

const isFilled = (value) => typeof value === 'string' && value.trim() !== '';

function readConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  return isFilled(url) && isFilled(key) ? { url: url.trim(), key: key.trim() } : null;
}

/**
 * Kill switch: true only when both the Supabase URL and the publishable key are
 * non-blank.
 */
export function isBackendConfigured() {
  return readConfig() !== null;
}

/**
 * The localStorage key under which supabase-js keeps the session:
 * `sb-<first label of the Supabase host>-auth-token`. This is supabase-js's own
 * default, passed explicitly so a "is there a stored session?" check and the
 * client can never disagree. It derives from the Supabase URL only, never from
 * the site's own location. Throws on a URL that cannot be parsed.
 */
export function supabaseStorageKey(supabaseUrl) {
  const { hostname } = new URL(supabaseUrl);
  const label = hostname.split('.')[0];
  if (!label) {
    throw new TypeError('The Supabase URL has no host to derive a storage key from.');
  }
  return `sb-${label}-auth-token`;
}

/**
 * Whether localStorage already holds a supabase-js session for this backend.
 * The app loads supabase-js eagerly only when this is true. False while the
 * kill switch is off, and false on any failure (a blocked storage, an
 * unparsable URL): "nothing stored" is the safe answer, since it only means
 * supabase-js is loaded later, on demand.
 */
export function hasStoredSession() {
  const config = readConfig();
  if (!config) {
    return false;
  }
  try {
    return window.localStorage.getItem(supabaseStorageKey(config.url)) !== null;
  } catch {
    return false;
  }
}

let pending = null;

async function createSupabaseClient() {
  const config = readConfig();
  if (!config) {
    throw new BackendNotConfiguredError();
  }
  // PKCE (Design: D10): auth-js defaults to the implicit flow, which would put
  // the session tokens in the callback URL. With `detectSessionInUrl` the client
  // itself exchanges the `?code=` of a callback while it initializes, and
  // `getSession()` waits for that. The app never calls `exchangeCodeForSession`:
  // a second exchange would race the first and burn the single-use verifier.
  const auth = {
    storageKey: supabaseStorageKey(config.url),
    flowType: 'pkce',
    detectSessionInUrl: true,
  };
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(config.url, config.key, { auth });
}

/**
 * Resolves to the one shared Supabase client, creating it on first use.
 * Concurrent first calls share the same pending promise, so only one client is
 * ever created. Rejects with `BackendNotConfiguredError` (without loading
 * supabase-js) while the kill switch is off. A failure is not cached: the next
 * call tries again.
 */
export function getSupabaseClient() {
  if (!pending) {
    pending = createSupabaseClient().catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

/**
 * One GET to the backend with the publishable key as its only credential: no
 * session and no client, so it never loads supabase-js.
 *
 * It fails closed. It rejects, without a request, while the kill switch is off
 * or the URL cannot be parsed; it rejects with `BackendRequestError` on a status
 * that is not a success, and with whatever `fetch` or `json()` raised
 * otherwise. A backend that does not answer within `PUBLIC_REQUEST_TIMEOUT_MS`
 * is given up on: the request is aborted and this rejects with the `AbortError`
 * of the abort.
 */
async function getPublicJson(path) {
  const config = readConfig();
  if (!config) {
    throw new BackendNotConfiguredError();
  }
  const endpoint = new URL(`${config.url.replace(/\/+$/, '')}${path}`);
  // Without a limit, a request that hangs would hold the caller back for as
  // long as the browser lets it. The timer runs until the body is read too, and
  // it is cleared whichever way this ends.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PUBLIC_REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      headers: { apikey: config.key },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new BackendRequestError(response.status);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The public Auth settings of the backend (`GET /auth/v1/settings`), which say
 * which sign-in providers are enabled (`external.google`). auth-js has no
 * public method for them, and the answer needs no session, so this is one plain
 * request (see `getPublicJson` for how it fails). A caller that shows something
 * only when the settings say so shows nothing in every failure.
 */
export async function fetchAuthSettings() {
  return getPublicJson('/auth/v1/settings');
}

/**
 * The public URL of a file in a public Storage bucket, or `null` when the
 * backend is not configured. Building it needs no request and no supabase-js,
 * so the public pages can show an uploaded image without downloading it.
 *
 * @param {string} bucket a public bucket, such as `news`
 * @param {string} path the file's path inside the bucket
 */
export function publicStorageUrl(bucket, path) {
  const config = readConfig();
  if (!config) return null;
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return `${config.url.replace(/\/+$/, '')}/storage/v1/object/public/${bucket}/${encoded}`;
}

/**
 * The rows of one table anyone may read (`GET /rest/v1/<table>?select=...`),
 * for the public catalog. A plain request, so a visitor of the public pages
 * never downloads supabase-js; the rows come back as PostgREST sends them (see
 * `getPublicJson` for how it fails).
 *
 * @param {string} table a table whose select policy lets anon read it
 * @param {string} columns the columns, comma separated; spaces are dropped
 */
export function fetchPublicRows(table, columns) {
  const query = new URLSearchParams({ select: columns.replace(/\s+/g, '') });
  return getPublicJson(`/rest/v1/${table}?${query}`);
}
