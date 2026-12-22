/**
 * Content-Security-Policy builder (Design: CSP contract).
 *
 * A pure function: the policy depends only on the Supabase URL passed in,
 * never on `import.meta.env` or the clock. A build-only Vite
 * `transformIndexHtml` plugin calls it and writes the result into a `<meta>`
 * tag.
 *
 * The origins listed are the ones the site uses today: Google Fonts (the
 * stylesheet import in `src/styles/typography.css`, the font files from
 * fonts.gstatic.com), the Google Maps embed on the Contact page and the
 * Supabase origin, for its API and the posters in its Storage. Google
 * OAuth is a top-level navigation, so it needs no entry. `script-src` stays
 * `'self'` plus the Turnstile script and never gains `'unsafe-inline'`.
 *
 * Supabase Realtime is not used. Adopting it requires adding the wss origin of
 * the same host to `connect-src`: under CSP3 a source with scheme `https`
 * never matches a `wss` URL, so `https://<ref>.supabase.co` alone blocks
 * `wss://<ref>.supabase.co/realtime/v1`.
 */

const HTTP_PROTOCOLS = ['http:', 'https:'];

/**
 * Reduces a configured Supabase URL to its origin (scheme + host + port; no
 * path, query or credentials). Returns `null` when nothing is configured and
 * throws on a malformed URL or a scheme other than http(s): a typo in the
 * deployment environment should fail the build, not ship a policy that
 * silently blocks every backend call.
 */
function connectOrigin(supabaseUrl) {
  if (supabaseUrl === undefined || supabaseUrl === null) return null;
  if (typeof supabaseUrl !== 'string') {
    throw new TypeError('supabaseUrl must be a string');
  }
  const trimmed = supabaseUrl.trim();
  if (trimmed === '') return null;

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`Invalid Supabase URL: ${JSON.stringify(trimmed)}`);
  }
  if (!HTTP_PROTOCOLS.includes(url.protocol)) {
    throw new Error(`Supabase URL must use http or https: ${JSON.stringify(trimmed)}`);
  }
  return url.origin;
}

/**
 * @param {{ supabaseUrl?: string | null }} [options]
 * @returns {string} the policy, directives joined by `'; '`, no trailing `;`
 */
// eslint-disable-next-line import/prefer-default-export
export function buildCsp({ supabaseUrl } = {}) {
  const origin = connectOrigin(supabaseUrl);
  const connectSrc = origin ? `connect-src 'self' ${origin}` : "connect-src 'self'";
  // The posters of Novedades are images of the public Supabase Storage bucket `news`.
  const imgSrc = origin ? `img-src 'self' data: ${origin}` : "img-src 'self' data:";

  return [
    "default-src 'self'",
    // Cloudflare Turnstile (the single-class sign-up): its script and its iframe.
    "script-src 'self' https://challenges.cloudflare.com",
    "style-src 'self' https://fonts.googleapis.com",
    // data: because the build inlines the small icon fonts of index.css.
    "font-src 'self' https://fonts.gstatic.com data:",
    imgSrc,
    // The map of the contact page, Turnstile and the YouTube videos.
    'frame-src https://www.google.com https://challenges.cloudflare.com https://www.youtube-nocookie.com',
    connectSrc,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}
