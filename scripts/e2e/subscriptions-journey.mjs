/*
 * Walks the pages of people and subscriptions (delivery 3) through the local
 * Supabase stack and its seed, in a real browser.
 *
 * It builds the site against the local stack and signs in as the seeded admin
 * (admin@example.test / local-admin-pass). In Personas it searches for a person
 * and opens their file, and sees the seeded "Posible coincidencia" on the
 * account that shares a confirmed email. On the file of Mariela Ccori (no
 * subscription yet) it creates a full subscription for the Merengue course with
 * a first payment, and sees it on the file, paid, and its payment under
 * "Pagos". In Inscripciones it confirms the pending request of Inés Valdez with
 * a payment, and sees it under "Confirmadas" and out of "Pendientes". Then a
 * seeded member who holds nothing (Hugo Campos, local-member-pass) signs in,
 * opens Clases, a style, follows "Inscribirme" to /enroll, sends the request,
 * and sees it pending, with "Anular solicitud", in Mi cuenta.
 *
 * It changes the seed's data, so it puts it back: before it starts and again
 * when it ends (whether it passes or not) it removes what it created (the
 * subscription of Mariela and the request of Hugo, with their payments) and
 * sets the request of Inés back to pending with no payment. A reset does the
 * same; this just makes the journey repeatable. A `securitypolicyviolation` is
 * a failure, as in the auth journey.
 *
 * The page is served on port 3000 and browsed as http://localhost:3000: see
 * auth-journey.mjs. It needs the local stack (Docker) with the seed
 * (`supabase db reset`), and is not part of CI.
 *
 * Usage: npm run test:e2e:subscriptions
 */
// The callbacks given to context.addInitScript run in the page.
/* eslint-env browser */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';
// The import resolver cannot follow vite's package.json "exports" map, the
// same limitation vite.config.js already carries this same rule off for.
// eslint-disable-next-line import/no-unresolved
import { build, preview } from 'vite';

import { SUPABASE_CLI } from '../db/test-db-lib.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// These mirror the explicit ports of supabase/config.toml.
const API_URL = 'http://127.0.0.1:34321';
const DB_CONTAINER = 'supabase_db_expresion-latina';
const PORT = 3000;
const SITE = `http://localhost:${PORT}`;
const STEP_TIMEOUT = 30000;

// The seed's logins and rows (supabase/seed.sql, supabase/README.md).
const ADMIN = { email: 'admin@example.test', password: 'local-admin-pass' };
const MEMBER = { email: 'hugo.campos@example.test', password: 'local-member-pass' };
const MARIELA = 'e5000000-0000-0000-0000-000000000005';
const INES_REQUEST = 'e7000000-0000-0000-0000-000000000007';
const HUGO_ACCOUNT = '00000000-0000-0000-0000-0000000000b8';

async function isUp(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

// Whether something already listens on the port, on either loopback address.
function portIsBusy(port) {
  const answers = (host) => new Promise((settle) => {
    const socket = connect({ host, port });
    socket.once('connect', () => {
      socket.destroy();
      settle(true);
    });
    socket.once('error', () => settle(false));
  });
  return Promise.all([answers('127.0.0.1'), answers('::1')]).then((busy) => busy.some(Boolean));
}

function readPublishableKey() {
  const result = spawnSync(`npx --yes ${SUPABASE_CLI} status -o json`, {
    shell: true,
    encoding: 'utf8',
  });
  const key = result.status === 0 ? JSON.parse(result.stdout).PUBLISHABLE_KEY : null;
  assert.ok(key, 'no pude leer la clave publicable del stack local con "supabase status"');
  return key;
}

function psql(sql) {
  const result = spawnSync(
    'docker',
    ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-tAc', sql],
    { encoding: 'utf8' },
  );
  if (result.error || result.status !== 0) {
    throw new Error(`psql falló: ${(result.stderr || result.error?.message || '').trim()}`);
  }
  return result.stdout.trim();
}

// Back to what the seed holds (see the header). Safe to run any number of times.
function restoreSeed() {
  const hugo = `(select id from public.people where profile_id = '${HUGO_ACCOUNT}')`;
  const mine = `select id from public.subscriptions where person_id in ('${MARIELA}', ${hugo})`;
  psql(`delete from public.subscription_payments where subscription_id in (${mine}) or subscription_id = '${INES_REQUEST}'`);
  psql(`delete from public.subscriptions where person_id in ('${MARIELA}', ${hugo})`);
  psql(
    "update public.subscriptions set status = 'pending', decided_at = null, decided_by = null "
    + `where id = '${INES_REQUEST}'`,
  );
}

// Today in Lima, from the database: the day a payment may be dated.
function limaToday() {
  const day = psql("select (now() at time zone 'America/Lima')::date::text");
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/, 'no pude leer la fecha de hoy de la base');
  return day;
}

// The name of this month in Spanish, the way the cycle list starts its options.
const monthName = () => new Intl.DateTimeFormat('es-PE', { month: 'long', timeZone: 'America/Lima' })
  .format(new Date());

async function openContext(browser, violations, problems) {
  const context = await browser.newContext();
  await context.exposeFunction('reportCspViolation', (text) => violations.push(text));
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      window.reportCspViolation(`${event.violatedDirective} blocked ${event.blockedURI}`);
    });
  });
  const allowed = [new URL(SITE).origin, new URL(API_URL).origin];
  await context.route((url) => !allowed.includes(url.origin), (request) => request.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(STEP_TIMEOUT);
  page.on('console', (message) => {
    if (message.type() === 'error' && /content security policy/i.test(message.text())) {
      problems.push(`error de consola sobre la política: ${message.text()}`);
    }
  });
  return { context, page };
}

async function signIn(page, { email, password }) {
  await page.goto(`${SITE}/login`);
  await page.getByLabel('Correo', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL(`${SITE}/`);
}

// Picks the option of a select whose text matches, whatever its exact wording.
async function pick(select, pattern) {
  // The options arrive after the page does.
  await select.locator('option', { hasText: pattern }).first().waitFor({ state: 'attached' });
  const texts = await select.locator('option').allTextContents();
  const label = texts.find((text) => pattern.test(text));
  assert.ok(label, `ninguna opción coincide con ${pattern}: ${texts.join(' | ')}`);
  await select.selectOption({ label });
}

async function adminLeg(page) {
  console.log('Ingresando como administrador y abriendo Personas...');
  await signIn(page, ADMIN);
  await page.goto(`${SITE}/admin/people`);
  await page.getByRole('heading', { level: 2, name: 'Personas' }).waitFor();

  console.log('Buscando por nombre y abriendo la ficha de una persona...');
  const search = page.getByLabel('Buscar por nombre, correo o teléfono');
  await search.fill('Mariela');
  const table = page.getByRole('table', { name: 'Personas del directorio' });
  await table.getByRole('link', { name: 'Mariela Ccori Huanca', exact: true }).waitFor();
  await table.getByRole('link', { name: 'Ana Quispe Mamani', exact: true }).waitFor({ state: 'detached' });
  assert.equal(await table.getByRole('row').count(), 2, 'la búsqueda "Mariela" debería dar una persona (y el encabezado)');
  await search.fill('Elena');
  await table.getByRole('button', { name: 'Posible coincidencia: vincular Elena Paredes', exact: true }).waitFor();
  await search.fill('Mariela');
  await table.getByRole('link', { name: 'Mariela Ccori Huanca', exact: true }).click();
  await page.waitForURL(/\/admin\/people\/[0-9a-f-]{36}$/);
  await page.getByRole('heading', { level: 2, name: 'Mariela Ccori Huanca' }).waitFor();
  await page.getByText('+51 987 000 005').waitFor();
  await page.getByText('Acepta recibirlas').waitFor();
  await page.getByText('Todavía no tiene suscripciones.').waitFor();

  console.log('Creando una suscripción completa de Merengue con su primer pago...');
  await page.getByRole('button', { name: 'Nueva suscripción' }).click();
  const panel = page.getByRole('dialog', { name: 'Nueva suscripción' });
  await pick(panel.getByRole('combobox', { name: 'Curso', exact: true }), /^Merengue/);
  await pick(panel.getByLabel('Ciclo', { exact: true }), new RegExp(`^${monthName()}`, 'i'));
  await panel.getByText('El ciclo completo cuesta S/ 120.00.').waitFor();
  await panel.getByLabel('Registrar el primer pago ahora').check();
  assert.equal(await panel.getByLabel('Monto', { exact: true }).inputValue(), '120', 'el pago no propuso el precio del ciclo');
  await panel.getByLabel('Medio', { exact: true }).selectOption('cash');
  await panel.getByLabel('Fecha del pago').fill(limaToday());
  await panel.getByRole('button', { name: 'Crear suscripción' }).click();

  console.log('Viendo la suscripción en la ficha...');
  const subscriptions = page.getByRole('table', { name: 'Suscripciones de la persona' });
  const row = subscriptions.getByRole('row').filter({ hasText: 'Merengue' });
  await row.getByText('Confirmada').waitFor();
  await row.getByText('Completo').waitFor();
  await row.getByText('Pagada · S/ 120.00').waitFor();
  assert.equal(
    psql(
      'select s.status || \'|\' || s.source || \'|\' || s.amount || \'|\' || sum(p.amount) '
      + 'from public.subscriptions s join public.subscription_payments p on p.subscription_id = s.id '
      + `where s.person_id = '${MARIELA}' group by s.id`,
    ),
    'confirmed|admin|120.00|120.00',
    'la base no guardó la suscripción y su pago como la ficha dice',
  );
  await page.getByRole('tab', { name: 'Pagos' }).click();
  const payments = page.getByRole('table', { name: 'Pagos de las suscripciones' });
  await payments.getByText('S/ 120.00').waitFor();
  await payments.getByText('Efectivo').waitFor();

  console.log('Confirmando la solicitud pendiente en Inscripciones...');
  await page.goto(`${SITE}/admin/subscriptions`);
  await page.getByRole('heading', { level: 2, name: 'Inscripciones' }).waitFor();
  const pending = page.getByRole('table', { name: 'Inscripciones pendientes' });
  await pending.getByRole('link', { name: 'Inés Valdez Rojas', exact: true }).waitFor();
  await pending.getByRole('button', { name: 'Confirmar Inés Valdez Rojas' }).click();
  const confirm = page.getByRole('dialog', { name: 'Confirmar inscripción' });
  await confirm.getByText('Pidió', { exact: true }).waitFor();
  await confirm.getByText('Salsa · Intermedio', { exact: true }).first().waitFor();
  // Every error at once (S13), the amount and the date start filled (the price asked, today).
  await confirm.getByRole('button', { name: 'Confirmar inscripción' }).click();
  await confirm.getByText('Elige el medio de pago.').waitFor();
  assert.equal(await confirm.getByLabel('Monto', { exact: true }).inputValue(), '170', 'el pago no propuso el precio de la solicitud');
  await confirm.getByLabel('Medio', { exact: true }).selectOption('transfer');
  assert.equal(await confirm.getByLabel('Fecha del pago').inputValue(), limaToday(), 'el pago no propuso la fecha de hoy');
  await confirm.getByRole('button', { name: 'Confirmar inscripción' }).click();
  await pending.getByRole('link', { name: 'Inés Valdez Rojas', exact: true }).waitFor({ state: 'detached' });
  await page.locator('label', { hasText: 'Confirmadas' }).click();
  const confirmed = page.getByRole('table', { name: 'Inscripciones confirmadas' });
  await confirmed.getByRole('row').filter({ hasText: 'Inés Valdez Rojas' }).getByText('Confirmada').waitFor();
  assert.equal(
    psql(
      'select s.status || \'|\' || sum(p.amount) || \'|\' || p.method '
      + 'from public.subscriptions s join public.subscription_payments p on p.subscription_id = s.id '
      + `where s.id = '${INES_REQUEST}' group by s.id, p.method`,
    ),
    'confirmed|170.00|transfer',
    'la base no confirmó la solicitud con su pago',
  );
}

async function memberLeg(page) {
  console.log('Ingresando como un miembro sin suscripciones y abriendo Clases...');
  await signIn(page, MEMBER);
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Clases' }).click();
  await page.waitForURL(`${SITE}/dances`);
  await page.getByRole('link', { name: /^Bachata/ }).first().click();
  await page.getByRole('heading', { level: 2, name: 'Cursos de este mes' }).waitFor();

  console.log('Siguiendo "Inscribirme" hasta /enroll y enviando la solicitud...');
  await page.getByRole('link', { name: /^Inscribirme en Bachata/ }).first().click();
  await page.waitForURL(/\/enroll\?course=/);
  await page.getByRole('heading', { level: 1, name: 'Inscribirme' }).waitFor();
  await page.getByText('Ciclo completo de ', { exact: false }).first().waitFor();
  await page.getByRole('button', { name: 'Enviar solicitud' }).click();
  await page.getByRole('heading', { level: 2, name: 'Recibimos tu solicitud' }).waitFor();
  await page.getByText('Pendiente', { exact: true }).first().waitFor();
  assert.equal(
    psql(
      "select s.status || '|' || s.source || '|' || count(p.id) "
      + 'from public.subscriptions s join public.subscription_plans p on p.subscription_id = s.id '
      + `where s.person_id = (select id from public.people where profile_id = '${HUGO_ACCOUNT}') `
      + 'group by s.id',
    ),
    'pending|web|1',
    'la base no guardó una solicitud web pendiente',
  );

  console.log('Viéndola pendiente en Mi cuenta...');
  await page.getByRole('link', { name: 'Ir a Mi cuenta' }).click();
  await page.waitForURL(`${SITE}/account`);
  const section = page.getByRole('region', { name: 'Mis suscripciones' });
  await section.getByText('Pendiente', { exact: true }).waitFor();
  await section.getByText('La academia confirmará tu inscripción cuando registre tu pago.').waitFor();
  await section.getByRole('button', { name: 'Anular solicitud' }).waitFor();
}

async function main() {
  if (!(await isUp(`${API_URL}/auth/v1/health`))) {
    console.error(
      `El stack local de Supabase no responde (la API en ${API_URL}).\n`
      + `Inícialo con: npx --yes ${SUPABASE_CLI} start -x vector, y carga la semilla con "supabase db reset".`,
    );
    process.exitCode = 1;
    return;
  }
  if (await portIsBusy(PORT)) {
    console.error(
      `El puerto ${PORT} está ocupado (¿hay un "npm run dev" abierto?). El sitio de esta prueba `
      + `debe servirse ahí, porque ${SITE} es la dirección que el stack local permite.`,
    );
    process.exitCode = 1;
    return;
  }

  const outDir = mkdtempSync(join(tmpdir(), 'el-subscriptions-e2e-'));
  const env = {
    VITE_SUPABASE_URL: API_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: null,
    VITE_KEEPALIVE_ALERT_DAYS: '3',
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  const violations = [];
  const problems = [];
  let server = null;
  let browser = null;

  try {
    env.VITE_SUPABASE_PUBLISHABLE_KEY = readPublishableKey();
    assert.equal(
      psql("select count(*) from auth.users where email in ('admin@example.test', 'hugo.campos@example.test')"),
      '2',
      'faltan el administrador o el miembro de la semilla: ejecuta "supabase db reset"',
    );
    restoreSeed();

    Object.assign(process.env, env);
    console.log('Construyendo el sitio contra el stack local...');
    await build({ root: repoRoot, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
    server = await preview({
      root: repoRoot,
      logLevel: 'warn',
      build: { outDir },
      preview: { port: PORT, strictPort: true },
    });

    browser = await chromium.launch();
    await adminLeg((await openContext(browser, violations, problems)).page);
    await memberLeg((await openContext(browser, violations, problems)).page);
  } catch (cause) {
    problems.push(cause.message);
  } finally {
    violations.forEach((violation) => problems.push(`violación de la política: ${violation}`));
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    try {
      restoreSeed();
    } catch (cause) {
      problems.push(`no pude devolver la semilla a su estado: ${cause.message}`);
    }
    try {
      if (browser) await browser.close();
      if (server) await server.close();
    } catch (cause) {
      console.error(`No pude cerrar el navegador o el servidor: ${cause.message}`);
    }
    rmSync(outDir, { recursive: true, force: true });
  }

  if (problems.length) {
    console.error(`\nEl recorrido de personas y suscripciones falló (${problems.length} problema(s)):`);
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exitCode = 1;
    return;
  }
  console.log(
    '\nEl recorrido funciona: Personas (búsqueda, ficha, coincidencia de cuenta), una suscripción '
    + 'completa con su primer pago, la solicitud pendiente confirmada con un pago, y una solicitud '
    + 'hecha desde Clases hasta Mi cuenta, sin violaciones de la política de seguridad.',
  );
}

await main();
