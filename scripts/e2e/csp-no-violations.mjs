/*
 * Proves the Content-Security-Policy the build ships does not break the site.
 *
 * The policy is a <meta> tag the build injects (src/shared/security/cspPlugin.js),
 * so only a real browser on a real build can say whether something the pages
 * need is blocked. This builds the site twice and visits every public route of
 * each build, collecting every `securitypolicyviolation` event and every
 * console error that names the policy:
 *
 *  1. The default build, with the backend feature off.
 *  2. A build with a (fake) Supabase project configured, which widens
 *     `connect-src` to that origin. On the public routes the only calls to that
 *     origin are the plain GETs of the public tables, which this check answers
 *     itself, so the pages show their content and the frames they embed (the map
 *     of the contact page, a YouTube video) are held to the policy too. The supabase-js chunk must
 *     not even be requested, because no session is stored: the feature stays lazy
 *     until it is needed. The one exception is the page of a style, which reads
 *     the packages it offers through supabase-js. This build
 *     also visits the privacy notice, which is static and so held to the same
 *     rule, and the login page, which uses the backend by design: it loads
 *     supabase-js and asks the (fake, here aborted) origin which providers are
 *     on, so on that page those requests are expected and only the policy
 *     violations count. The account page and the pages of the administration
 *     (the people list, the person file and the attendance page) start a session on
 *     mount, which loads supabase-js by design too, before they send a visitor
 *     with no session to the login page.
 *
 * The privacy notice, the email link page (/auth/confirm, visited with no
 * token, so it shows its invalid-link state), the account page (/account,
 * which sends a visitor with no session to the login page) and the pages of
 * the administration (/admin/people, the person file under it and
 * /admin/attendance, which do the same), the terms page and a single class's
 * page exist only while the feature is on, so the first build also visits them,
 * expecting the not-found page. The second build visits the terms page, static
 * like the privacy notice, and a single class's page, which starts a session.
 *
 * It writes nothing tracked: each build
 * goes to a temporary directory that is removed afterwards. Requests to any
 * other origin (Google Fonts, the map) are aborted instead of sent, so the
 * check needs no network, and an aborted request is not a policy violation.
 *
 * Usage: npm run test:e2e:csp
 */
// The callbacks given to page.addInitScript and page.evaluate run in the page.
/* eslint-env browser */
import assert from 'node:assert/strict';
import {
  mkdtempSync, readdirSync, readFileSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';
// The import resolver cannot follow vite's package.json "exports" map, the
// same limitation vite.config.js already carries this same rule off for.
// eslint-disable-next-line import/no-unresolved
import { build, preview } from 'vite';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// vite preview's own default, pinned and strict like the content check: a port
// already in use fails loudly instead of serving whatever was running there.
const PORT = 4173;

const FAKE_SUPABASE_ORIGIN = 'https://abcd1234.supabase.co';

// Marker of the supabase-js bundle (auth-js's client class survives minifying).
const SUPABASE_JS_MARKER = 'GoTrueClient';

// The public catalog every page reads without a session, with plain GETs and
// never through supabase-js (src/features/catalog/adapters/catalogAdapter.js), and
// the news of the home page; each with the rows this check answers.
const PUBLIC_ROWS = {
  genres: [{
    id: 'salsa', name: 'Salsa', kind: 'class', description: '', accent_color: null, position: 1,
  }],
  teachers: [{
    id: 'ana', name: 'Ana Ruiz', short_name: 'Ana', bio: '', achievements: [], position: 1,
  }],
  studio: [{
    name: 'Academia', address: 'Av. Uno 1', city: 'Lima', country: 'Perú', map_embed_url: 'https://www.google.com/maps/embed?pb=1',
  }],
  videos: [{
    id: 'v1', title: 'Salsa', asset_key: null, youtube_id: 'AbCdEf12345', genre_id: 'salsa', teacher_id: null, position: 1,
  }],
  ...Object.fromEntries([
    'teacher_genres', 'holidays', 'courses', 'course_cycles', 'cycle_slots', 'rooms', 'class_cancellations',
    'class_postponements', 'class_replacements', 'rental_blocks', 'single_class_offers', 'cancelled_single_classes',
    'reviews', 'news',
  ].map((table) => [table, []])),
};
const publicRowsOf = (request, pathname) => (request.method() === 'GET' && pathname.startsWith('/rest/v1/')
  ? PUBLIC_ROWS[pathname.slice('/rest/v1/'.length)] : undefined);

// The frame each page embeds once its content is there.
const FRAMES = {
  '/contact': 'https://www.google.com/maps/embed',
  '/dances/salsa/videos': 'https://www.youtube-nocookie.com/embed/',
};

// The pages that depend on the feature switch. `heading` is what proves the
// page rendered under the policy, and that it is the right page and not a blank
// one. `usesBackend` says whether the page talks to Supabase by design: the
// login page does, the privacy notice never does.
const NOT_FOUND_HEADING = 'No encontramos esta página';
const PRIVACY_PATH = '/privacy';
const PRIVACY_HEADING = 'Aviso de privacidad';
// Opened with no token, so it shows its invalid-link state without any request.
const CONFIRM_PATH = '/auth/confirm';
const CONFIRM_HEADING = 'Enlace no válido';
// With the feature off it is not found; with it on and no session it redirects
// to the login page.
const ACCOUNT_PATH = '/account';
// Same as the account page: with the feature on and no session the admin check
// starts one and redirects to the login page, so no administrator is needed.
const ADMIN_PEOPLE_PATH = '/admin/people';
// The person file. The id is well formed and belongs to nobody, which
// changes nothing here: the admin check turns the visitor away before the page
// asks for anything.
const ADMIN_PERSON_PATH = `${ADMIN_PEOPLE_PATH}/00000000-0000-4000-8000-000000000000`;
// The attendee list: the same admin check stands in front of it.
const ADMIN_ATTENDANCE_PATH = '/admin/attendance';
// The terms page is static, like the privacy notice.
const TERMS_PATH = '/terms';
const TERMS_HEADING = 'Términos y condiciones';
// A single class's page. The catalog holds no such class here, so it says the
// class is gone. The page starts a session on mount, to sign a member up as
// themselves, so it loads supabase-js by design.
const SINGLE_CLASS_PATH = '/single-classes/00000000-0000-4000-8000-000000000000';

// The privacy notice goes before the login page: the login page's retries of a
// request that fails can land after its visit, and the check that attributes a
// request to a visit must not blame the page visited next.
const VARIANTS = [
  {
    name: 'feature off (default build)',
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    supabaseOrigin: null,
    featureRoutes: [
      { path: PRIVACY_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
      { path: CONFIRM_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
      { path: ACCOUNT_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
      { path: ADMIN_PEOPLE_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
      { path: ADMIN_PERSON_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
      { path: ADMIN_ATTENDANCE_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
      { path: TERMS_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
      { path: SINGLE_CLASS_PATH, heading: NOT_FOUND_HEADING, usesBackend: false },
    ],
  },
  {
    name: 'feature on (Supabase configured)',
    env: {
      VITE_SUPABASE_URL: FAKE_SUPABASE_ORIGIN,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_fake',
    },
    supabaseOrigin: FAKE_SUPABASE_ORIGIN,
    featureRoutes: [
      { path: PRIVACY_PATH, heading: PRIVACY_HEADING, usesBackend: false },
      { path: CONFIRM_PATH, heading: CONFIRM_HEADING, usesBackend: false },
      { path: TERMS_PATH, heading: TERMS_HEADING, usesBackend: false },
      { path: SINGLE_CLASS_PATH, heading: 'Clase suelta', usesBackend: true },
      { path: '/login', heading: 'Ingresar', usesBackend: true },
      // No session is stored, so the account page starts one (it loads supabase-js
      // by design) and sends the visitor to the login page.
      { path: ACCOUNT_PATH, heading: 'Ingresar', usesBackend: true },
      // The same for the admin pages: no session is stored, so the admin check
      // starts one and sends the visitor to the login page before anything of the
      // administration is requested or shown.
      { path: ADMIN_PEOPLE_PATH, heading: 'Ingresar', usesBackend: true },
      { path: ADMIN_PERSON_PATH, heading: 'Ingresar', usesBackend: true },
      { path: ADMIN_ATTENDANCE_PATH, heading: 'Ingresar', usesBackend: true },
    ],
  },
];

const PUBLIC_ROUTES = [
  '/',
  '/teachers',
  '/teachers/ana',
  '/dances',
  '/dances/salsa/videos',
  '/schedules',
  '/contact',
  '/esta-direccion-no-existe',
];
// The page of a style offers its courses and packages, and packages are read
// through supabase-js.
const PUBLIC_ROUTES_WITH_BACKEND = ['/dances/salsa/videos'];

// The files of a build whose text contains the marker.
function chunksContaining(outDir, marker) {
  const assets = join(outDir, 'assets');
  return readdirSync(assets)
    .filter((file) => file.endsWith('.js'))
    .filter((file) => readFileSync(join(assets, file), 'utf8').includes(marker));
}

async function visitRoutes(browser, baseUrl, variant, routes, supabaseChunks) {
  const problems = [];
  const context = await browser.newContext();
  const page = await context.newPage();
  const { origin } = new URL(baseUrl);
  // The public routes first, then the pages that depend on the feature switch.
  // Those that use the backend by design are not held to the "no backend
  // request" check.
  const visits = [
    ...routes.map((path) => ({
      path,
      usesBackend: Boolean(variant.supabaseOrigin) && PUBLIC_ROUTES_WITH_BACKEND.includes(path),
    })),
    ...variant.featureRoutes,
  ];
  let visit = { path: '', usesBackend: false };

  await context.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.cspViolations.push(`${event.violatedDirective} blocked ${event.blockedURI}`);
    });
  });

  // Nothing leaves the machine; whatever is aborted is still seen by 'request'.
  await context.route((url) => url.origin !== origin, (route) => {
    const { origin: target, pathname } = new URL(route.request().url());
    const rows = target === variant.supabaseOrigin && publicRowsOf(route.request(), pathname);
    return rows
      ? route.fulfill({ json: rows, headers: { 'access-control-allow-origin': '*' } })
      : route.abort();
  });

  page.on('console', (message) => {
    if (message.type() === 'error' && /content security policy/i.test(message.text())) {
      problems.push(`${visit.path}: error de consola sobre la política: ${message.text()}`);
    }
  });
  page.on('request', (request) => {
    if (visit.usesBackend) {
      return;
    }
    const { origin: target, pathname } = new URL(request.url());
    if (variant.supabaseOrigin && target === variant.supabaseOrigin
      && !publicRowsOf(request, pathname)) {
      problems.push(`${visit.path}: pidió ${request.url()} sin una sesión guardada.`);
    }
    if (target === origin && supabaseChunks.some((chunk) => pathname.endsWith(chunk))) {
      problems.push(`${visit.path}: cargó el paquete de supabase-js (${pathname}) sin una sesión guardada.`);
    }
  });

  for (const next of visits) {
    visit = next;
    // eslint-disable-next-line no-await-in-loop
    await page.goto(`${baseUrl}${next.path.slice(1)}`, { waitUntil: 'networkidle' });
    // eslint-disable-next-line no-await-in-loop
    const rendered = await page.locator('#root > *').count();
    if (!rendered) {
      problems.push(`${next.path}: la página no mostró nada.`);
    }
    if (next.heading) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await page.getByRole('heading', { level: 1, name: next.heading }).waitFor({ timeout: 10000 });
      } catch {
        problems.push(`${next.path}: la página no mostró el encabezado "${next.heading}".`);
      }
    }
    if (variant.supabaseOrigin && FRAMES[next.path]) {
      try {
        // A frame loads when it comes into view, and only then the policy speaks.
        // eslint-disable-next-line no-await-in-loop
        await page.locator(`iframe[src^="${FRAMES[next.path]}"]`).first().scrollIntoViewIfNeeded({ timeout: 10000 });
        // eslint-disable-next-line no-await-in-loop
        await page.waitForLoadState('networkidle');
      } catch {
        problems.push(`${next.path}: la página no mostró el marco de ${FRAMES[next.path]}.`);
      }
    }
    // eslint-disable-next-line no-await-in-loop
    const violations = await page.evaluate(() => window.cspViolations);
    violations.forEach((violation) => problems.push(`${next.path}: violación de la política: ${violation}`));
  }

  await context.close();
  return problems;
}

async function checkVariant(browser, variant, routes) {
  const outDir = mkdtempSync(join(tmpdir(), 'el-csp-e2e-'));
  const previous = Object.fromEntries(
    Object.keys(variant.env).map((key) => [key, process.env[key]]),
  );
  let server = null;

  try {
    // vite.config.js and the client bundle both read these from process.env,
    // where they win over any .env file, so each build is exactly its variant.
    Object.assign(process.env, variant.env);

    console.log(`Construyendo el sitio: ${variant.name}...`);
    await build({
      root: repoRoot,
      logLevel: 'warn',
      build: { outDir, emptyOutDir: true },
    });

    const supabaseChunks = chunksContaining(outDir, SUPABASE_JS_MARKER);
    // The chunk is emitted whenever the client is reachable, even with the
    // feature off; what matters is that no public route ever requests it. It
    // must exist, or the "never requested" check below proves nothing.
    assert.ok(
      supabaseChunks.length > 0,
      'el sitio debería traer el paquete de supabase-js como un archivo aparte (si no, esta comprobación no prueba nada)',
    );

    server = await preview({
      root: repoRoot,
      logLevel: 'warn',
      build: { outDir },
      preview: { port: PORT, strictPort: true },
    });
    const [baseUrl] = server.resolvedUrls.local;

    console.log(`Visitando ${routes.length + variant.featureRoutes.length} rutas: ${variant.name}...`);
    return await visitRoutes(browser, baseUrl, variant, routes, supabaseChunks);
  } finally {
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    try {
      if (server) await server.close();
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  }
}

async function main() {
  const problems = [];
  let browser = null;

  try {
    browser = await chromium.launch();
    for (const variant of VARIANTS) {
      // eslint-disable-next-line no-await-in-loop
      const found = await checkVariant(browser, variant, PUBLIC_ROUTES);
      found.forEach((problem) => problems.push(`[${variant.name}] ${problem}`));
    }
  } catch (cause) {
    problems.push(cause.message);
  } finally {
    try {
      if (browser) await browser.close();
    } catch (cause) {
      console.error(`No pude cerrar el navegador: ${cause.message}`);
    }
  }

  if (problems.length) {
    console.error(`\nLa política de seguridad rompe el sitio (${problems.length} problema(s)):`);
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exitCode = 1;
    return;
  }

  console.log(
    '\nNinguna ruta pública viola la política de seguridad, con la función apagada y encendida, '
    + 'ni tampoco el aviso de privacidad ni la página del enlace del correo (no encontrados con la '
    + 'función apagada, sin pedir al backend más que el catálogo público con la función encendida) ni la página de '
    + 'ingreso ni las de la cuenta y de administración (Personas, la ficha de una persona y '
    + 'la de asistencia: no encontradas con la función apagada; con la función encendida y sin sesión '
    + 'llevan al ingreso).',
  );
}

await main();
