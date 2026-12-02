/*
 * Drives a real sign-up and a real password reset through the local Supabase
 * stack, in a real browser.
 *
 * The unit tests fake the backend, and the CSP check fakes its origin, so
 * neither proves that what the app sends is what Supabase Auth accepts. This
 * does: it builds the site against the local stack, opens the login page, signs
 * a new account up, reads the confirmation email from Mailpit, opens its
 * /auth/confirm link, presses "Confirmar mi correo", and checks that the member
 * ends on the home page signed in with no consent screen, and that the profile
 * recorded the consent of the current notice version. It opens the same link
 * again to see the real "expired or already used" answer and the resend form.
 * It then signs in again with the password, once with a wrong one, to see the
 * real "wrong credentials" answer map to its message. Last, the reset leg: it
 * asks for a reset from the login page, opens the link of the recovery email,
 * presses "Continuar", sets a new password, and checks that the new password
 * signs in and the old one does not. Then the member leg, while the member is
 * still no administrator: with no payment the public schedule has no notice about the
 * membership, a legend that explains the two icons, and on every card the same check
 * as everyone's; tapping it opens a prompt to enrol (a dialog with the WhatsApp link,
 * whose Escape and close button give the focus back) and calls no server. With a
 * payment that starts later and none that covers today, the same dialog says the day
 * the membership starts and how to ask for an earlier start. With a payment recorded with SQL
 * a class offers the round toggle "Confirmar asistencia" with a check (at least
 * 4.4rem wide, with no style attribute) and, once confirmed, "Cancelar asistencia"
 * with an X and the caption "Vas a esta clase" (the row holds the times as HH:MM:SS
 * and a future starts_at, and a reload still shows "Cancelar", which proves the page
 * reads those times back as HH:MM); cancelling leaves no row. A payment deleted
 * behind the page that was already open makes the next tap open the same prompt,
 * with every check still there and no error (the bug of checks that vanished). A
 * payment that ends today makes a class of another day say "Tu membresía vence el"
 * on its card; deleting it brings the checks back with their prompt. Then the
 * admin leg, before the account is deleted: while the member is no administrator
 * the menu has no "Admin" and /admin/members is the not-found page; the account
 * is promoted with SQL, the page is reloaded (the profile loads once per
 * session), and the menu opens the directory, where the member is searched by
 * email and their page opened. There a payment is recorded (the start typed,
 * the end from "+1 mes", and the row in the database equal to what the form
 * showed), corrected to end yesterday, which makes the member inactive, and
 * refused when it overlaps (the real 23P01, read off the response). A payment
 * deleted with SQL behind the page's back is then corrected, and another one
 * deleted, to see the real answer of no row matched (NOT_FOUND) twice; the last
 * payment is deleted with its two-step confirmation.
 * Then the keep-alive notice: a heartbeat four days old shows it,
 * `public.keepalive()` takes it away, and no row at all shows none either.
 * Then, still an administrator and with no payment at all, the public schedule:
 * administrators have free access to classes, so the first class of a day offers
 * "Confirmar asistencia" with no message about the membership, the request reads
 * the own rows only, confirming goes through the real policy and leaves one row,
 * a reload still shows "Cancelar asistencia", and cancelling leaves no row.
 * Last of the admin area, the attendee list, while the member is still an
 * administrator: a class of the schedule is confirmed with SQL, and "Asistencia"
 * in the sub-navigation opens on today; the day of that class, picked in the strip
 * of days and searched for the member's name, lists the class, and its line chosen
 * shows it with the member listed under it. The request is checked
 * (the week from today, the name through the profiles embed, no filter on a
 * member, the rows in pages of 500 by id) and so is the row (the database prints
 * its times as HH:MM:SS and the page shows them as HH:MM). Then a confirmation for
 * a time that is never in the schedule and 520 more are added, which makes the
 * list need a second request: it must start after the last id of the first, and
 * the two together must be exactly the rows of the database, with the
 * confirmation that matches no class under "Clases que cambiaron: a quién avisar",
 * in the card of its class, its name a link to the member page. Back
 * on the home page, the account is made a plain member again with SQL, and
 * /admin/attendance is the not-found page, with no "Admin" in the menu and no
 * request for the confirmations.
 * Then the account leg: the menu offers "Mi cuenta" and no "Ingresar", the
 * account page shows the name, the email and the consent on record, "Cerrar
 * sesión" brings "Ingresar" back, a new sign-in reaches the page again, and
 * "Eliminar mi cuenta" erases the auth user and its profile, after which that
 * account can no longer sign in. A `securitypolicyviolation` anywhere in the
 * journey is a failure.
 *
 * Every date the legs use comes from one reading of the Lima day, taken when the
 * run starts. The legs that depend on it (the member attendance, the payments, the
 * heartbeat notice and the attendee list) check, before they start, that the Lima
 * day is still that one, and read it again if they fail. When it has changed, the
 * run stops with a message that says it crossed Lima midnight, followed by the
 * failure, and is run again, instead of failing on a date that is off by a day.
 * A crossing outside those legs changes no date, and is not looked for.
 *
 * The page is served on port 3000 and browsed as http://localhost:3000, never
 * 127.0.0.1: supabase/config.toml names that origin as the site URL and in the
 * redirect allowlist, and the PKCE verifier lives in the origin the callback
 * returns to. Requests to any other origin (Google Fonts, the map) are aborted.
 *
 * It needs the local stack (Docker) and, unlike the other checks, is not part
 * of `npm run test:e2e` or of CI. It creates one account, e2e-auth-<time>@
 * example.test, and removes it again, with its profile, its payments, its
 * confirmations and its email, whether the journey passes or not (the account leg
 * deletes it itself; the cleanup then finds nothing left to remove). The admin
 * leg also changes `public.ops_heartbeat`, which belongs to the project: its row
 * is saved before the first change and put back exactly by the cleanup (removed
 * if there was none). The build is pinned to VITE_KEEPALIVE_ALERT_DAYS=3, so a
 * local env file cannot change what the notice does.
 *
 * Usage: npm run test:e2e:auth
 */
// The callbacks given to context.addInitScript and page.evaluate run in the page.
/* eslint-env browser */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';
// The import resolver cannot follow vite's package.json "exports" map, the
// same limitation vite.config.js already carries this same rule off for.
// eslint-disable-next-line import/no-unresolved
import { build, preview } from 'vite';

import { SUPABASE_CLI } from '../db/test-db-lib.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// These mirror the explicit ports of supabase/config.toml: [api] port for the
// API and [local_smtp] port for Mailpit. Change them together.
const API_URL = 'http://127.0.0.1:34321';
const MAILPIT_URL = 'http://127.0.0.1:34324';
// supabase_db_<project_id>; the project_id is in supabase/config.toml.
const DB_CONTAINER = 'supabase_db_expresion-latina';

// The site URL and the redirect allowlist of supabase/config.toml.
const PORT = 3000;
const SITE = `http://localhost:${PORT}`;

// supabase-js keeps the session under sb-<first label of the API host>-auth-token
// (src/shared/backend/client.js). For 127.0.0.1 that label is "127".
const STORAGE_KEY = `sb-${new URL(API_URL).hostname.split('.')[0]}-auth-token`;

const NOTICE_VERSION = readFileSync(
  resolve(repoRoot, 'src/features/accounts/domain/noticeVersion.js'),
  'utf8',
).match(/CURRENT_NOTICE_VERSION = '([^']+)'/)?.[1];

const STEP_TIMEOUT = 30000;
const EMAIL = `e2e-auth-${Date.now()}@example.test`;
const NAME = 'Prueba E2E';
const PASSWORD = 'abcdefg1';
const NEW_PASSWORD = 'abcdefg2';
const WRONG_PASSWORD = 'otraclave1';

// The subjects of the two templates in supabase/config.toml.
const CONFIRMATION_SUBJECT = 'Confirma tu cuenta de Expresión Latina';
const RECOVERY_SUBJECT = 'Restablece tu contraseña de Expresión Latina';

async function isUp(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

// Whether something already listens on the port, on either loopback address.
// vite's strictPort only sees the address the preview binds to, and the browser
// would try the other one for "localhost" and land on that other server.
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

// The key is public by design but is still not printed: nothing here needs to.
function readPublishableKey() {
  // A single command string and no argument list: Windows needs a shell to run
  // npx, and every part of it is a constant of this file.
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

// The id of the test account in the database. `step` says what it is needed for,
// so that a step that cannot find the account says which step it was.
function testUserId(step) {
  const userId = psql(`select id from auth.users where email = '${EMAIL}'`);
  assert.ok(userId, `no encontré la cuenta de prueba en la base ${step}`);
  return userId;
}

async function mailpit(path, init) {
  const response = await fetch(`${MAILPIT_URL}${path}`, init);
  assert.ok(response.ok, `Mailpit respondió ${response.status} a ${path}`);
  return response;
}

async function messagesTo(address) {
  const { messages } = await (await mailpit('/api/v1/messages?limit=200')).json();
  return messages.filter(
    (message) => message.To.some((to) => to.Address.toLowerCase() === address),
  );
}

// The link of the email with this subject: the app's own confirmation page with
// the token hash, built by the template from the site URL.
async function waitForEmailLink(address, subject, type) {
  const deadline = Date.now() + STEP_TIMEOUT;
  while (Date.now() < deadline) {
    const message = (await messagesTo(address)).find((candidate) => candidate.Subject === subject);
    if (message) {
      const { HTML: html } = await (await mailpit(`/api/v1/message/${message.ID}`)).json();
      const link = /href="([^"]*\/auth\/confirm\?[^"]*)"/.exec(html)?.[1]?.replaceAll('&amp;', '&');
      assert.ok(link, `el correo "${subject}" no trae el enlace a /auth/confirm`);
      assert.ok(
        link.startsWith(`${SITE}/auth/confirm?token_hash=`) && link.endsWith(`&type=${type}`),
        `el enlace del correo "${subject}" no tiene la forma esperada`,
      );
      return link;
    }
    await sleep(300);
  }
  throw new Error(`el correo "${subject}" no llegó a Mailpit en ${STEP_TIMEOUT / 1000} segundos`);
}

// What the page shows in its alerts, for a failure message that says why.
async function visibleAlerts(page) {
  const alerts = await page.getByRole('alert').allTextContents();
  return alerts.length ? ` (la página muestra: "${alerts.join('" / "')}")` : '';
}

// Succeeding ends on the home page; if it does not, say where it stopped.
async function expectHome(page, step) {
  try {
    await page.waitForURL(`${SITE}/`);
  } catch {
    const where = new URL(page.url()).pathname;
    throw new Error(
      `${step} no terminó en la página de inicio, sino en ${where}${await visibleAlerts(page)}`,
    );
  }
}

async function signedInAs(page, address) {
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
  assert.ok(stored, 'no quedó una sesión guardada en el navegador');
  assert.equal(JSON.parse(stored).user.email, address, 'la sesión guardada es de otra cuenta');
}

// The journey navigates (to the confirmation link and back, and to the login
// page again), and a global in the page is lost at every navigation. So the
// violations are handed to Node as they happen.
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

// The first request to this path with this method that the page sends from now on.
const nextResponse = (page, method, path) => {
  const answer = page.waitForResponse(
    (response) => response.url().includes(path) && response.request().method() === method,
  );
  // If nothing is ever sent, this must not surface later as an unhandled rejection.
  answer.catch(() => {});
  return answer;
};

// The first request of this kind that the page sends from now on.
const nextRequest = (page, method, table) => nextResponse(page, method, `/rest/v1/${table}`);

// The public Auth settings, which tell the login page whether Google is on.
const nextAuthSettings = (page) => nextResponse(page, 'GET', '/auth/v1/settings');

// Waits until the page has drawn what an answer told it. The page reads the body,
// sets its state and React draws it in a task of its own, with no timer in between.
// So once the body has arrived and two animation frames have gone by, whatever is
// going to appear has appeared, which a fixed pause could only guess at.
async function drawnFrom(page, answer, incompleteMessage) {
  assert.equal(await answer.finished(), null, incompleteMessage);
  await page.evaluate(() => new Promise((settle) => {
    requestAnimationFrame(() => requestAnimationFrame(settle));
  }));
}

async function signUp(page) {
  console.log('Abriendo la página de ingreso...');
  const settings = nextAuthSettings(page);
  await page.goto(`${SITE}/login`);
  await page.getByRole('heading', { level: 1, name: 'Ingresar' }).waitFor();
  const answer = await settings;
  assert.equal(answer.status(), 200, 'el stack no contestó los ajustes de Auth');
  await page.waitForLoadState('networkidle');
  // Google (and the consent box that goes with it) is drawn from that answer
  // (GoogleButton), so nothing is counted before the page has drawn it: an absence
  // is only worth asserting once the answer that could have ended it has been used.
  await drawnFrom(page, answer, 'la respuesta de los ajustes de Auth no llegó completa');
  assert.equal(
    await page.getByRole('button', { name: 'Continuar con Google' }).count(),
    0,
    'el botón de Google no debería verse: el stack local tiene Google apagado',
  );
  assert.equal(
    await page.getByRole('checkbox').count(),
    0,
    'la vista de ingreso no debería pedir el consentimiento: sin Google no condiciona nada',
  );

  console.log(`Creando la cuenta ${EMAIL}...`);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByLabel('Nombre completo').fill(NAME);
  await page.getByLabel('Correo', { exact: true }).fill(EMAIL);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('checkbox', { name: /Leí y acepto/ }).check();
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  try {
    await page.getByRole('status').filter({ hasText: 'Te enviamos un correo' }).waitFor();
  } catch {
    throw new Error(`no apareció el aviso de que se envió el correo${await visibleAlerts(page)}`);
  }
}

async function confirmByEmail(page) {
  console.log('Esperando el correo de confirmación en Mailpit...');
  const link = await waitForEmailLink(EMAIL, CONFIRMATION_SUBJECT, 'email');

  console.log('Abriendo el enlace de confirmación: no debe verificarse hasta pulsar el botón...');
  await page.goto(link);
  await page.getByRole('heading', { level: 1, name: 'Confirmar correo' }).waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(
    await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
    null,
    'abrir el enlace ya inició sesión: debería esperar al botón',
  );
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expectHome(page, 'la confirmación del correo');
  await page.waitForLoadState('networkidle');
  assert.equal(
    await page.getByRole('heading', { name: 'Necesitamos tu consentimiento' }).count(),
    0,
    'la página pidió el consentimiento otra vez',
  );
  await signedInAs(page, EMAIL);

  console.log('Comprobando el consentimiento guardado en la base...');
  const consent = psql(
    "select p.consent_version || '|' || (p.consent_at is not null)::text "
    + 'from public.profiles p join auth.users u on u.id = p.id '
    + `where u.email = '${EMAIL}'`,
  );
  assert.equal(consent, `${NOTICE_VERSION}|true`, 'el perfil no guardó la versión del aviso y la hora');

  console.log('Abriendo el mismo enlace otra vez: ya se usó...');
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.goto(link);
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await page.getByRole('alert').filter({ hasText: 'El enlace venció o ya se usó.' }).waitFor();
  await page.getByRole('button', { name: 'Reenviar correo de confirmación' }).waitFor();
}

async function signInAgain(page) {
  console.log('Ingresando de nuevo con la contraseña (primero una equivocada)...');
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.goto(`${SITE}/login`);
  await page.getByLabel('Correo', { exact: true }).fill(EMAIL);
  await page.getByLabel('Contraseña', { exact: true }).fill(WRONG_PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos.' }).waitFor();

  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expectHome(page, 'el ingreso con la contraseña');
  await signedInAs(page, EMAIL);
}

async function resetPassword(page) {
  console.log('Pidiendo el enlace para restablecer la contraseña...');
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.goto(`${SITE}/login`);
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click();
  await page.getByRole('heading', { level: 1, name: 'Restablecer contraseña' }).waitFor();
  await page.getByLabel('Correo', { exact: true }).fill(EMAIL);
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  try {
    await page.getByRole('status').filter({ hasText: 'Si existe una cuenta con ese correo' }).waitFor();
  } catch {
    throw new Error(`no apareció el aviso del enlace enviado${await visibleAlerts(page)}`);
  }

  console.log('Esperando el correo de recuperación en Mailpit...');
  const link = await waitForEmailLink(EMAIL, RECOVERY_SUBJECT, 'recovery');

  console.log('Abriendo el enlace de recuperación y pulsando "Continuar"...');
  await page.goto(link);
  await page.getByRole('heading', { level: 1, name: 'Restablecer contraseña' }).waitFor();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel('Repite la contraseña', { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  try {
    await page.getByRole('status').filter({ hasText: 'Tu contraseña se actualizó.' }).waitFor();
  } catch {
    throw new Error(`no apareció el aviso de la contraseña cambiada${await visibleAlerts(page)}`);
  }
  await signedInAs(page, EMAIL);

  console.log('Cerrando la sesión y probando la contraseña vieja y la nueva...');
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.goto(`${SITE}/login`);
  await page.getByLabel('Correo', { exact: true }).fill(EMAIL);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos.' }).waitFor();

  await page.getByLabel('Contraseña', { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expectHome(page, 'el ingreso con la contraseña nueva');
  await signedInAs(page, EMAIL);
}

// The signed-in member's menu, which in a desktop-wide window is the inline bar.
const mainMenu = (page) => page.getByRole('navigation', { name: 'Principal' });

// A calendar day is no instant. The dates of the payments are 'YYYY-MM-DD'
// strings worked out in UTC, never through new Date('YYYY-MM-DD') (midnight in
// the zone of this machine) and never through SQL interval math, which clamps at
// the end of a month in ways the app has its own rule for. Only "today" comes
// from the database, on the Lima calendar, the way the app counts it (see
// limaToday below).
function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const LONG_DATE = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'UTC' });

// How the page writes a day: "19 de octubre de 2026".
function longDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return LONG_DATE.format(new Date(Date.UTC(year, month - 1, day)));
}

const DAY_LABEL = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
});

// How the attendee list names a day in its strip of days: "lunes, 26 de octubre".
function dayLabel(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return DAY_LABEL.format(new Date(Date.UTC(year, month - 1, day)));
}

const rangeText = (startsOn, endsOn) => `Del ${longDate(startsOn)} al ${longDate(endsOn)}`;

// The Lima day this run works with, read ONCE and in ONE query, so that the date
// and the weekday cannot come from two different days and every leg counts from
// the same "today". The page works out its own today from the clock of the
// browser, so a run that crosses Lima midnight would fail on a date that is off
// by a day, with a mismatch that says nothing of the cause.
let limaDay = null;
function limaToday() {
  if (limaDay === null) {
    const [date, weekday] = psql(
      "select (now() at time zone 'America/Lima')::date::text || '|' "
      + "|| extract(dow from (now() at time zone 'America/Lima'))::int",
    ).split('|');
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/, 'no pude leer la fecha de hoy de la base');
    limaDay = { date, weekday: Number(weekday) };
  }
  return limaDay;
}

// The Lima day as the database counts it now.
const limaNow = () => psql("select (now() at time zone 'America/Lima')::date::text");

// What the run says when the Lima day is no longer the one it started with.
const midnightMessage = (step, started, now) => (
  `${step}: la prueba cruzó la medianoche de Lima (empezó el ${started} y ya es ${now}): `
  + 'vuelve a correrla'
);

// What a leg does before the checks that depend on a date: it fails, saying why,
// when the Lima day is no longer the one the run started with.
function expectSameLimaDay(step) {
  const { date } = limaToday();
  const now = limaNow();
  assert.equal(now, date, midnightMessage(step, date, now));
}

// Runs a leg that depends on the Lima day. It checks the day before the leg starts
// and, if the leg fails, reads it once more before the failure goes on: a leg that
// was running when Lima midnight went by fails on a date that is off by a day, and
// that mismatch says nothing of the cause. If the day has changed, the failure is
// replaced by the midnight message, with the failure as its cause; if it has not,
// or if it cannot be read, the failure goes on exactly as it was.
async function onLimaDay(step, leg) {
  expectSameLimaDay(step);
  try {
    return await leg();
  } catch (failure) {
    let now = null;
    try {
      now = limaNow();
    } catch {
      // The day cannot be read, and the failure of the leg is what there is to report.
    }
    const { date } = limaToday();
    if (now !== null && now !== date) {
      throw new Error(midnightMessage(step, date, now), { cause: failure });
    }
    throw failure;
  }
}

// The payments of a member as the database holds them: "start|end" for each,
// oldest first, joined by commas.
const periodsOf = (userId) => psql(
  "select coalesce(string_agg(starts_on::text || '|' || ends_on::text, ',' order by starts_on), '') "
  + `from public.paid_periods where member_id = '${userId}'`,
);

// public.ops_heartbeat belongs to the project, not to this run, and the notice
// leg has to change it. Its one row is saved before the first change (null: not
// touched yet; '': there was no row) and put back by the cleanup.
let savedHeartbeat = null;
const heartbeatNow = () => psql(
  "select coalesce((select last_ping_at::text from public.ops_heartbeat where id = 1), '')",
);

// Polls a count: the page needs a moment to show what was just saved.
async function expectCount(locator, expected, message) {
  const deadline = Date.now() + STEP_TIMEOUT;
  let count = await locator.count();
  while (count !== expected && Date.now() < deadline) {
    await sleep(200);
    count = await locator.count();
  }
  assert.equal(count, expected, message);
}

const paymentRows = (page) => page
  .getByRole('region', { name: 'Pagos registrados' })
  .getByRole('listitem');

// The group of shortcuts for the end is labelled "Atajos para la fecha de fin",
// so the fields are found by their exact label.
const startsOnField = (page) => page.getByLabel('Fecha de inicio', { exact: true });
const endsOnField = (page) => page.getByLabel('Fecha de fin', { exact: true });

async function openPaymentForm(page) {
  await page.getByRole('button', { name: 'Registrar pago', exact: true }).click();
  await page.getByRole('form', { name: 'Registrar pago' }).waitFor();
}

// A form that saved goes away once the page has read the member again; one that
// was refused stays, with its message.
async function saveAndClose(page, formName, step) {
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  try {
    await page.getByRole('form', { name: formName }).waitFor({ state: 'detached' });
  } catch {
    throw new Error(`${step} no cerró el formulario${await visibleAlerts(page)}`);
  }
}

// Records a payment with both dates typed, and returns once the form is gone.
async function recordPayment(page, startsOn, endsOn, step) {
  await openPaymentForm(page);
  await startsOnField(page).fill(startsOn);
  await endsOnField(page).fill(endsOn);
  await saveAndClose(page, 'Registrar pago', step);
  await page.getByText(rangeText(startsOn, endsOn), { exact: true }).waitFor();
}

const paymentGone = (page) => page
  .getByRole('alert')
  .filter({ hasText: 'Este pago ya no existe. Mostramos la lista al día.' });

// How the page names what can be done to a payment: the button that edits it, the
// button that deletes it, and the question that the second one opens.
const editButton = (page, startsOn, endsOn) => page.getByRole('button', {
  name: `Editar el pago: ${rangeText(startsOn, endsOn)}`,
  exact: true,
});
const deleteButton = (page, startsOn, endsOn) => page.getByRole('button', {
  name: `Eliminar el pago: ${rangeText(startsOn, endsOn)}`,
  exact: true,
});
const deleteQuestion = (page) => page.getByRole('group', {
  name: '¿Eliminar este pago? Esta acción no se puede deshacer.',
});

// What the member is told when the payment they act on has been deleted behind
// the page's back: the page is still showing it, and the database answers that
// no row matched. The notice stays, the list is read again without the row, and
// the form or the question that found out is gone.
async function expectPaymentGone(page, answer, gone, step) {
  const response = await answer;
  assert.equal(response.status(), 200, `${step}: la base no contestó con un 200`);
  assert.deepEqual(await response.json(), [], `${step}: la base debía contestar que ninguna fila coincidió`);
  try {
    await paymentGone(page).waitFor();
  } catch {
    throw new Error(`${step}: no apareció el aviso de que el pago ya no existe${await visibleAlerts(page)}`);
  }
  await page.getByText(gone, { exact: true }).waitFor({ state: 'detached' });
}

// Before the account is promoted, and the promotion itself.
async function adminAccess(page) {
  console.log('Comprobando que un miembro que no es administrador no ve la administración...');
  await mainMenu(page).getByRole('link', { name: 'Mi cuenta' }).waitFor();
  assert.equal(
    await mainMenu(page).getByRole('link', { name: 'Admin', exact: true }).count(),
    0,
    'el menú ofrece "Admin" a un miembro que no es administrador',
  );
  await page.goto(`${SITE}/admin/members`);
  await page.getByRole('heading', { level: 1, name: 'No encontramos esta página' }).waitFor();
  assert.equal(
    await page.getByRole('heading', { level: 1, name: 'Administración' }).count(),
    0,
    'la administración se mostró a un miembro que no es administrador',
  );

  console.log('Haciendo administrador a ese miembro con SQL y recargando la página...');
  const userId = testUserId('antes de hacerla administradora');
  psql(`update public.profiles set is_admin = true where id = '${userId}'`);
  assert.equal(
    psql(`select is_admin::text from public.profiles where id = '${userId}'`),
    'true',
    'la base no marcó a la cuenta de prueba como administradora',
  );
  // The profile loads once per session, so the page learns of it on a reload.
  await page.reload();
  await page.getByRole('heading', { level: 1, name: 'Administración' }).waitFor();
  // The admin layout has no public menu: its own menu leads back to the site.
  await page.getByRole('link', { name: 'Volver al sitio' }).waitFor();
}

// From the menu to the page of the member.
async function adminMemberPage(page, userId) {
  console.log('Abriendo Personas desde el menú y el directorio de miembros, buscando a la cuenta y abriendo su página...');
  await page.getByRole('link', { name: 'Volver al sitio' }).click();
  await expectHome(page, 'la vuelta al inicio con el menú de administrador');
  await mainMenu(page).getByRole('link', { name: 'Admin', exact: true }).click();
  await page.waitForURL(`${SITE}/admin/people`);
  await page.getByRole('heading', { level: 2, name: 'Personas' }).waitFor();
  // Since delivery 3 the menu opens Personas; the members directory, where this leg records
  // paid periods, stays at its address off the menu.
  await page.goto(`${SITE}/admin/members`);
  await page.getByRole('heading', { level: 2, name: 'Miembros' }).waitFor();

  await page.getByLabel('Buscar por nombre o correo').fill(EMAIL);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('status').filter({ hasText: /^1 miembro$/ }).waitFor();
  await page.getByRole('link', { name: NAME, exact: true }).click();
  await page.waitForURL(`${SITE}/admin/members/${userId}`);
  await page.getByRole('heading', { level: 2, name: NAME }).waitFor();
  await page.getByText(EMAIL, { exact: true }).waitFor();
  await page.getByText('Inactivo', { exact: true }).waitFor();
  await page.getByText('Sin pagos registrados', { exact: true }).waitFor();
  await page.getByText('Todavía no hay pagos registrados.', { exact: true }).waitFor();
}

// Record, correct, refuse an overlap, find a payment gone twice, delete.
async function adminPayments(page, userId) {
  const { date: today } = limaToday();
  const yesterday = addDays(today, -1);

  console.log('Registrando un pago que empieza hace cinco días y termina con "+1 mes"...');
  const start = addDays(today, -5);
  await openPaymentForm(page);
  await startsOnField(page).fill(start);
  await page.getByRole('button', { name: '+1 mes', exact: true }).click();
  const end = await endsOnField(page).inputValue();
  assert.match(end, /^\d{4}-\d{2}-\d{2}$/, '"+1 mes" no llenó la fecha de fin');
  await saveAndClose(page, 'Registrar pago', 'el registro del pago');
  await page.getByText('Activo', { exact: true }).waitFor();
  await page.getByText(rangeText(start, end), { exact: true }).waitFor();
  await page.getByText(`Pagado hasta ${longDate(end)}`, { exact: true }).waitFor();
  assert.equal(
    periodsOf(userId),
    `${start}|${end}`,
    'la base no guardó las fechas que mostraba el formulario',
  );

  console.log('Corrigiendo el pago: el fin pasa a ser ayer y el miembro queda inactivo...');
  await editButton(page, start, end).click();
  await page.getByRole('form', { name: 'Editar pago' }).waitFor();
  await endsOnField(page).fill(yesterday);
  await saveAndClose(page, 'Editar pago', 'la corrección del pago');
  await page.getByText('Inactivo', { exact: true }).waitFor();
  await page.getByText(rangeText(start, yesterday), { exact: true }).waitFor();
  await page.getByText(`Último vencimiento: ${longDate(yesterday)}`, { exact: true }).waitFor();
  assert.equal(periodsOf(userId), `${start}|${yesterday}`, 'la base no guardó la corrección');

  console.log('Registrando un pago que se cruza con el anterior: la base lo rechaza (23P01)...');
  await openPaymentForm(page);
  await startsOnField(page).fill(addDays(today, -3));
  await endsOnField(page).fill(addDays(today, 10));
  const refused = nextRequest(page, 'POST', 'paid_periods');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const refusal = await refused;
  assert.equal(refusal.ok(), false, 'la base aceptó el pago que se cruzaba con otro');
  assert.equal((await refusal.json()).code, '23P01', 'la base no rechazó el cruce con el código 23P01');
  try {
    await page
      .getByRole('alert')
      .filter({ hasText: 'Esas fechas se cruzan con otro pago de este miembro.' })
      .waitFor();
  } catch {
    throw new Error(`no apareció el aviso de que las fechas se cruzan${await visibleAlerts(page)}`);
  }
  assert.equal(periodsOf(userId), `${start}|${yesterday}`, 'el pago que se cruzaba quedó guardado');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('form', { name: 'Registrar pago' }).waitFor({ state: 'detached' });

  console.log('Borrando un pago en la base a espaldas de la página y corrigiéndolo...');
  const secondStart = today;
  const secondEnd = addDays(today, 9);
  await recordPayment(page, secondStart, secondEnd, 'el registro del segundo pago');
  assert.equal(
    periodsOf(userId),
    `${start}|${yesterday},${secondStart}|${secondEnd}`,
    'la base no guardó el segundo pago',
  );
  psql(`delete from public.paid_periods where member_id = '${userId}' and starts_on = '${secondStart}'`);
  await editButton(page, secondStart, secondEnd).click();
  await page.getByRole('form', { name: 'Editar pago' }).waitFor();
  await endsOnField(page).fill(addDays(today, 8));
  const corrected = nextRequest(page, 'PATCH', 'paid_periods');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  const staleEdit = 'la corrección de un pago que ya no existe';
  await expectPaymentGone(page, corrected, rangeText(secondStart, secondEnd), staleEdit);
  await page.getByRole('form', { name: 'Editar pago' }).waitFor({ state: 'detached' });
  await expectCount(
    paymentRows(page),
    1,
    `${staleEdit}: la lista no se leyó de nuevo sin el pago borrado`,
  );

  console.log('Borrando otro pago en la base a espaldas de la página y eliminándolo...');
  const thirdStart = addDays(today, 12);
  const thirdEnd = addDays(today, 20);
  await recordPayment(page, thirdStart, thirdEnd, 'el registro del tercer pago');
  psql(`delete from public.paid_periods where member_id = '${userId}' and starts_on = '${thirdStart}'`);
  await deleteButton(page, thirdStart, thirdEnd).click();
  await deleteQuestion(page).waitFor();
  const erased = nextRequest(page, 'DELETE', 'paid_periods');
  await page.getByRole('button', { name: 'Sí, eliminar el pago', exact: true }).click();
  const staleDelete = 'la eliminación de un pago que ya no existe';
  await expectPaymentGone(page, erased, rangeText(thirdStart, thirdEnd), staleDelete);
  await expectCount(
    paymentRows(page),
    1,
    `${staleDelete}: la lista no se leyó de nuevo sin el pago borrado`,
  );
  assert.equal(periodsOf(userId), `${start}|${yesterday}`, 'la base cambió el pago que quedaba');

  console.log('Eliminando el último pago: primero se cancela, después se confirma...');
  const question = deleteQuestion(page);
  await deleteButton(page, start, yesterday).click();
  await question.waitFor();
  await question.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await question.waitFor({ state: 'detached' });
  assert.equal(periodsOf(userId), `${start}|${yesterday}`, 'cancelar la pregunta eliminó el pago');

  await deleteButton(page, start, yesterday).click();
  await question.waitFor();
  await question.getByRole('button', { name: 'Sí, eliminar el pago', exact: true }).click();
  await page.getByText('Todavía no hay pagos registrados.', { exact: true }).waitFor();
  await page.getByText('Sin pagos registrados', { exact: true }).waitFor();
  await page.getByText('Inactivo', { exact: true }).waitFor();
  assert.equal(periodsOf(userId), '', 'la base conserva pagos después de eliminar el último');
}

// The notice about the keep-alive: any admin page has it, so the page of the
// member stays where it is and is only reloaded.
const keepaliveNotice = (page) => page
  .getByRole('status')
  .filter({ hasText: 'ping de mantenimiento' });

// Reloads the page and waits for the answer of the heartbeat, so that a notice
// that is not there is not simply a notice that has not come yet.
async function reloadAfterHeartbeat(page) {
  const answered = nextRequest(page, 'GET', 'ops_heartbeat');
  await page.reload();
  let answer;
  try {
    answer = await answered;
  } catch {
    throw new Error('la página no pidió el latido (ops_heartbeat) al recargarse');
  }
  await page.getByRole('heading', { level: 2, name: NAME }).waitFor();
  await page.waitForLoadState('networkidle');
  // The notice is drawn from that answer (KeepaliveBanner).
  await drawnFrom(page, answer, 'la respuesta del latido no llegó completa');
}

async function adminNotice(page) {
  console.log('Comprobando el aviso del latido: con un último ping de hace cuatro días...');
  savedHeartbeat = heartbeatNow();
  psql(
    'insert into public.ops_heartbeat (id, last_ping_at) '
    + "values (1, now() - interval '4 days') "
    + 'on conflict (id) do update set last_ping_at = excluded.last_ping_at',
  );
  const pingDay = psql(
    "select (last_ping_at at time zone 'America/Lima')::date::text "
    + 'from public.ops_heartbeat where id = 1',
  );
  await reloadAfterHeartbeat(page);
  await keepaliveNotice(page).waitFor();
  const stale = (await keepaliveNotice(page).textContent()).trim();
  assert.ok(
    stale.startsWith(`El último ping de mantenimiento registrado fue el ${longDate(pingDay)}, hace 4 días.`),
    `el aviso no dice cuándo fue el último ping: "${stale}"`,
  );
  assert.ok(stale.includes('«Keep-alive ping»'), `el aviso no nombra el flujo: "${stale}"`);

  console.log('...sin aviso después de un ping nuevo (public.keepalive())...');
  psql('select public.keepalive()');
  await reloadAfterHeartbeat(page);
  assert.equal(await keepaliveNotice(page).count(), 0, 'el aviso sigue después de un ping reciente');

  console.log('...y sin aviso tampoco si la tabla está vacía (nunca hubo un ping)...');
  psql('delete from public.ops_heartbeat');
  await reloadAfterHeartbeat(page);
  assert.equal(await keepaliveNotice(page).count(), 0, 'hay un aviso con la tabla del latido vacía');
}

// The day of the classes the two attendance legs use: Monday, or Tuesday when today
// is Monday, so that the next date of a class is never today, whatever the time of
// day (a class that started earlier today would be a different card state). That
// date is between tomorrow and a week ahead, so it is always inside the window the
// pages look at. "Today" is the Lima day of the run (limaToday).
function classDay() {
  const { date: today, weekday: weekdayToday } = limaToday();
  const weekday = weekdayToday === 1 ? 2 : 1;
  return {
    today,
    weekday,
    dayName: weekday === 2 ? 'Martes' : 'Lunes',
    classDate: addDays(today, (weekday - weekdayToday + 7) % 7),
  };
}

// The schedule the page shows comes from the database of the local stack (since the
// catalog moved there), so a class is read there too, from the cycle covering its date:
// the same rule src/features/catalog/domain/academyRows.js applies.
const SLOTS_WITH_THEIR_CLASS = 'from public.cycle_slots cs '
  + 'join public.course_cycles cc on cc.id = cs.cycle_id '
  + 'join public.courses c on c.id = cc.course_id '
  + 'join public.genres g on g.id = c.genre_id '
  + 'join public.rooms r on r.id = c.room_id ';

const coveringDate = (date) => `cc.starts_on <= '${date}' `
  + `and (cc.ends_on is null or cc.ends_on >= '${date}')`;

// The room key of a class: the slug of its room, the way slugifyRoom of
// src/features/attendance/domain/occurrences.js writes it. It is written again
// here because that module is bundled by vite and node cannot load it. If the two
// ever differ, the class confirmed below lands under "Clases que cambiaron: a
// quién avisar" and not under its class, and the leg says so. The diacritics are the
// range U+0300-U+036F written as an escape, as COMBINING_MARKS_PATTERN does there,
// so that this source stays ASCII and the two copies can be compared at a glance.
const roomKeyOf = (room) => room
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

// The first class of a date, as the snapshot that a confirmation of it keeps.
function firstClassOn(classDate, weekday) {
  const row = psql(
    "select to_char(cs.starts_at, 'HH24:MI'), to_char(cs.ends_at, 'HH24:MI'), g.id, g.name, r.name "
    + `${SLOTS_WITH_THEIR_CLASS}where cs.weekday = ${weekday} and ${coveringDate(classDate)} `
    + 'order by cs.starts_at, cs.ends_at limit 1',
  );
  assert.ok(row, `el horario no tiene ninguna clase el ${classDate}`);
  const [startTime, endTime, genreId, genreName, roomLabel] = row.split('|');
  return {
    startTime, endTime, genreId, genreName, roomKey: roomKeyOf(roomLabel), roomLabel,
  };
}

// Whether any class of the schedule of the days the pages read starts at `start`.
const scheduleHasStart = (fromDate, toDate, start) => psql(
  `select count(*) ${SLOTS_WITH_THEIR_CLASS}where cs.starts_at = '${start}' `
  + `and cc.starts_on <= '${toDate}' and (cc.ends_on is null or cc.ends_on >= '${fromDate}')`,
) !== '0';

// The first card of the column of a weekday on the public schedule, and what the
// attendance control of that card can show: the round toggle (named by the action it
// performs) and, once the class is confirmed, the caption next to it.
function firstCardOf(page, dayName) {
  const card = page.getByRole('region', { name: dayName }).getByRole('article').first();
  return {
    card,
    confirmButton: card.getByRole('button', { name: 'Confirmar asistencia' }),
    cancelButton: card.getByRole('button', { name: 'Cancelar asistencia' }),
    caption: card.getByText('Vas a esta clase', { exact: true }),
  };
}

// A member whose membership is not active is told by the prompt that a tap on a check
// opens, and nowhere else: the page has no notice for it (owner: "Con el modal, el
// texto ya no iría"), and a card does not repeat it.
async function expectNoMembershipText(page, step) {
  assert.equal(
    await page.getByText(/Tu membresía no está activa|Matricúlate/).count(),
    0,
    `${step}: la página dice que la membresía no está activa sin que nadie toque la marca`,
  );
}

// The prompt that asks a member with no active membership to enrol (F2b), the legend
// above the schedule and the two icons of the toggles.
const MODAL_TITLE = 'Necesitas una membresía activa';
const membershipDialog = (page) => page.getByRole('dialog', { name: MODAL_TITLE });
const legendOf = (page) => page.locator('p.attendance-legend');
const checkIcon = (toggle) => toggle.locator('svg.attendance-icon--check');
const crossIcon = (toggle) => toggle.locator('svg.attendance-icon--cross');

// The legend says what the two icons do, and draws them as real elements.
async function expectLegend(page, step) {
  const legend = legendOf(page);
  await legend.waitFor();
  assert.equal(
    (await legend.textContent()).replace(/\s+/g, ' ').trim(),
    'Toca para confirmar tu asistencia y para cancelarla.',
    `${step}: la leyenda no dice lo esperado`,
  );
  assert.equal(await legend.getByRole('img', { name: 'el check' }).count(), 1, `${step}: la leyenda no dibuja el check`);
  assert.equal(await legend.getByRole('img', { name: 'la equis' }).count(), 1, `${step}: la leyenda no dibuja la equis`);
}

const hasFocus = (locator) => locator.evaluate((element) => element === document.activeElement);

// Tapping the check of a member with no active membership opens the prompt: a modal
// dialog with the WhatsApp link, the focus inside, and no request to the server.
// Escape and the close button close it and give the focus back to the check.
async function expectEnrolPrompt(page, toggle, step) {
  const writes = [];
  const watch = (request) => {
    if (request.method() !== 'GET' && request.url().includes('/rest/v1/attendance_confirmations')) {
      writes.push(request.method());
    }
  };
  page.on('request', watch);
  try {
    const dialog = membershipDialog(page);
    await toggle.click();
    await dialog.waitFor();
    assert.equal(await dialog.getAttribute('aria-modal'), 'true', `${step}: el aviso no es modal`);
    assert.equal(
      await dialog.getByRole('link', { name: 'Escríbenos por WhatsApp' }).count(),
      1,
      `${step}: el aviso no ofrece el enlace de WhatsApp`,
    );
    assert.equal(
      await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
      'Cerrar',
      `${step}: el foco no pasó al botón de cerrar`,
    );
    assert.deepEqual(writes, [], `${step}: tocar la marca llamó al servidor (${writes.join(', ')})`);

    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.ok(await hasFocus(toggle), `${step}: con Escape el foco no volvió a la marca`);

    await toggle.click();
    await dialog.waitFor();
    await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.ok(await hasFocus(toggle), `${step}: con el botón el foco no volvió a la marca`);
    assert.deepEqual(writes, [], `${step}: el aviso llamó al servidor al cerrarse`);
  } finally {
    page.off('request', watch);
  }
}

// The toggle is a light round icon button: as wide and as tall as the tap target of
// the site (4.4rem, that is 44px with the root at 62.5%), a circle, and with no
// style attribute anywhere in the control (the CSP allows none).
async function expectRoundToggle(page, toggle, step) {
  const box = await toggle.boundingBox();
  assert.ok(box, `${step}: el botón no tiene tamaño en la página`);
  assert.ok(
    box.width >= 44 && box.height >= 44,
    `${step}: el botón mide ${box.width}x${box.height} y debe medir al menos 44x44 (4.4rem)`,
  );
  assert.equal(box.width, box.height, `${step}: el botón no es un círculo (${box.width}x${box.height})`);
  assert.equal(
    await toggle.evaluate((element) => getComputedStyle(element).borderRadius),
    '50%',
    `${step}: el botón no es redondo`,
  );
  assert.equal(
    await page.locator('.attendance-control [style]').count(),
    0,
    `${step}: el control de asistencia tiene un atributo style`,
  );
}

// The first card of the day's column is what the legs work with, so it must be the
// class that the schedule puts first. That is first by its start only, the way the
// page sorts (a stable sort on the start over the order of the data, in
// src/data/selectors.js): no sort uses the name, which is here to tell which class
// the card is, and the schedule has no two classes of a day at one start. Returns
// the start the card shows.
async function expectFirstClass(card, firstClass) {
  const start = await card.locator('time').first().getAttribute('datetime');
  assert.match(start ?? '', /^\d{2}:\d{2}$/, 'la clase no muestra su hora de inicio');
  assert.equal(
    start,
    firstClass.startTime,
    'la primera tarjeta del día no empieza a la hora de la primera clase del horario',
  );
  assert.equal(
    await card.getByRole('heading', { level: 3, name: firstClass.genreName, exact: true }).count(),
    1,
    `la primera tarjeta del día no es la clase "${firstClass.genreName}" que el horario pone primero`,
  );
  return start;
}

// The member leg: the attendance controls of the public schedule, against the real
// PostgREST. The class is the first one of the day `classDay` gives. The member is
// no administrator yet: an administrator's policies read everyone's rows, and the
// own-rows filters of the page would go unproven.
async function memberAttendanceLeg(page) {
  const userId = testUserId('antes de la asistencia');
  const {
    today, weekday, dayName, classDate,
  } = classDay();
  const firstClass = firstClassOn(classDate, weekday);

  const {
    card, confirmButton, cancelButton, caption,
  } = firstCardOf(page, dayName);
  const confirmationsOf = () => psql(
    `select count(*) from public.attendance_confirmations where member_id = '${userId}'`,
  );
  const expectNoLoadError = async (step) => {
    assert.equal(
      await page.getByText('No pudimos cargar tu asistencia.').count(),
      0,
      `${step}: la página no pudo leer la asistencia${await visibleAlerts(page)}`,
    );
  };

  console.log('Abriendo los horarios sin ningún pago: las marcas de todos y el aviso solo al tocar...');
  await page.goto(`${SITE}/schedules`);
  await page.getByRole('heading', { level: 1, name: 'Horarios' }).waitFor();
  const start = await expectFirstClass(card, firstClass);
  await confirmButton.waitFor();
  await expectNoMembershipText(page, 'sin pagos');
  assert.equal(
    await card.getByText(/Tu membresía/).count(),
    0,
    'la clase de un miembro inactivo repite el mensaje de membresía inactiva',
  );
  assert.equal(
    await card.getByRole('link', { name: 'Escríbenos por WhatsApp' }).count(),
    0,
    'la clase de un miembro inactivo repite el enlace de WhatsApp',
  );
  // F2b: the card shows the check like everyone's, and tapping it asks to enrol.
  await confirmButton.waitFor();
  assert.equal(await checkIcon(confirmButton).count(), 1, 'la marca de un miembro sin pagos no es un check');
  await expectLegend(page, 'sin pagos');
  await expectNoLoadError('sin pagos');
  await expectEnrolPrompt(page, confirmButton, 'sin pagos');
  assert.equal(await confirmationsOf(), '0', 'el aviso de matricularse dejó una confirmación');
  // The owner's copy: no promise about the payment.
  await confirmButton.click();
  const enrol = membershipDialog(page);
  await enrol.waitFor();
  assert.equal(
    (await enrol.locator('p').textContent()).trim(),
    'Para confirmar tu asistencia, primero matricúlate. Escríbenos por WhatsApp.',
    'el texto del aviso para matricularse no es el acordado',
  );
  await page.keyboard.press('Escape');
  await enrol.waitFor({ state: 'detached' });

  console.log('Registrando un pago con SQL y recargando: la clase se puede confirmar...');
  psql(
    'insert into public.paid_periods (member_id, starts_on, ends_on) '
    + `values ('${userId}', '${today}', '${addDays(today, 30)}')`,
  );
  const periodsRead = nextRequest(page, 'GET', 'paid_periods');
  await page.reload();
  await confirmButton.waitFor();
  await card.getByText(`Próxima clase: ${longDate(classDate)}`, { exact: true }).waitFor();
  await expectNoMembershipText(page, 'con un pago');
  assert.equal(await confirmButton.getAttribute('aria-pressed'), 'false', 'el botón sin confirmar está presionado');
  await expectRoundToggle(page, confirmButton, 'el botón de confirmar');
  assert.equal(await checkIcon(confirmButton).count(), 1, 'el botón de confirmar no muestra un check');
  assert.equal(await crossIcon(confirmButton).count(), 0, 'el botón de confirmar muestra una equis');
  await expectLegend(page, 'con un pago');
  // What the real PostgREST was asked: the own rows only, from today, in order.
  const periodsResponse = await periodsRead;
  const periodsUrl = new URL(periodsResponse.url());
  assert.equal(periodsResponse.status(), 200, 'la lectura de los pagos propios no dio 200');
  assert.equal(periodsUrl.searchParams.get('member_id'), `eq.${userId}`);
  assert.equal(periodsUrl.searchParams.get('ends_on'), `gte.${today}`);
  assert.equal(periodsUrl.searchParams.get('order'), 'starts_on.asc');
  await expectNoLoadError('con un pago');

  console.log('Confirmando la asistencia...');
  await confirmButton.click();
  await caption.waitFor();
  await cancelButton.waitFor();
  assert.equal(await cancelButton.getAttribute('aria-pressed'), 'true', 'el botón confirmado no está presionado');
  await expectRoundToggle(page, cancelButton, 'el botón de cancelar');
  assert.equal(await crossIcon(cancelButton).count(), 1, 'el botón de cancelar no muestra una equis');
  assert.equal(await checkIcon(cancelButton).count(), 0, 'el botón de cancelar muestra un check');
  assert.equal(await checkIcon(caption).count(), 1, 'el texto "Vas a esta clase" no empieza con un check');
  assert.equal(await confirmationsOf(), '1', 'la confirmación no quedó en la base');
  // The database prints a time as HH:MM:SS, and the starts_at it computed is ahead.
  // Only the row of this class: another leg's confirmations are not this check's.
  assert.match(
    psql(
      "select start_time::text || '|' || end_time::text || '|' || (starts_at > now())::text "
      + `from public.attendance_confirmations where member_id = '${userId}' `
      + `and class_date = '${classDate}' and start_time = '${start}'`,
    ),
    new RegExp(`^${start}:00\\|\\d{2}:\\d{2}:00\\|true$`),
    'la fila guardada no tiene las horas HH:MM:SS con segundos en cero ni un starts_at futuro',
  );

  console.log('Recargando: la confirmación sigue (la hora HH:MM:SS se normaliza)...');
  await page.reload();
  await cancelButton.waitFor();
  await caption.waitFor();
  assert.equal(await confirmButton.count(), 0, 'tras recargar, la clase confirmada ofrece confirmar');
  await expectNoLoadError('con la confirmación');

  console.log('Cancelando la asistencia...');
  await cancelButton.click();
  await confirmButton.waitFor();
  assert.equal(await caption.count(), 0, 'la clase cancelada sigue diciendo que el miembro va');
  assert.equal(await confirmationsOf(), '0', 'la cancelación no borró la fila');

  // F2b, the stale page: it was loaded while the payment existed. The payment is
  // deleted behind it, the database refuses the confirm, and the checks used to
  // vanish. Now the same prompt opens, every check stays and no error is shown.
  console.log('Borrando el pago con la página ya abierta: tocar la marca abre el aviso y las marcas se quedan...');
  psql(`delete from public.paid_periods where member_id = '${userId}'`);
  const stale = membershipDialog(page);
  await confirmButton.click();
  await stale.waitFor();
  assert.equal(await confirmationsOf(), '0', 'la base aceptó una confirmación sin pago');
  assert.equal(await page.getByRole('alert').count(), 0, `se mostró un error en vez del aviso${await visibleAlerts(page)}`);
  assert.equal(
    (await stale.getByRole('heading', { level: 2 }).textContent()).trim(),
    'Necesitas una membresía activa',
    'tras el rechazo el aviso no pide matricularse',
  );
  assert.equal(await confirmButton.count(), 1, 'la marca de la clase desapareció tras el rechazo');
  assert.ok(
    await page.getByRole('button', { name: 'Confirmar asistencia' }).count() >= 1,
    'las marcas desaparecieron tras el rechazo',
  );
  await page.keyboard.press('Escape');
  await stale.waitFor({ state: 'detached' });
  assert.ok(await hasFocus(confirmButton), 'tras el rechazo el foco no volvió a la marca');
  psql(
    'insert into public.paid_periods (member_id, starts_on, ends_on) '
    + `values ('${userId}', '${today}', '${addDays(today, 30)}')`,
  );

  console.log('Acortando el pago hasta hoy: una clase de otro día avisa cuándo vence...');
  psql(`update public.paid_periods set ends_on = '${today}' where member_id = '${userId}'`);
  await page.reload();
  await card.getByText(`Tu membresía vence el ${longDate(today)}.`, { exact: true }).waitFor();
  assert.equal(await card.getByRole('button').count(), 0, 'una clase fuera del pago ofrece un botón');
  // The member is active today, so there is nothing to say about the membership: the
  // message of the card is about the class.
  await expectNoMembershipText(page, 'con el pago acortado');
  await expectNoLoadError('con el pago acortado');

  console.log('Borrando el pago: vuelven las marcas, con su aviso al tocarlas...');
  psql(`delete from public.paid_periods where member_id = '${userId}'`);
  await page.reload();
  // The checks are back for a member with no payment, and nothing says why until one is tapped.
  await confirmButton.waitFor();
  assert.equal(await card.getByText(/Tu membresía/).count(), 0, 'la clase repite el aviso de membresía inactiva');
  await expectNoMembershipText(page, 'sin pagos otra vez');
  assert.equal(await membershipDialog(page).count(), 0, 'el aviso de matricularse está abierto sin que nadie toque la marca');

  // Option A (owner): a member with a payment that starts later, and none that covers
  // today, is told the day it starts and that an earlier start is asked for.
  console.log('Un pago que empieza más adelante: el aviso dice desde cuándo empieza la membresía...');
  const later = addDays(today, 10);
  psql(
    'insert into public.paid_periods (member_id, starts_on, ends_on) '
    + `values ('${userId}', '${later}', '${addDays(later, 30)}')`,
  );
  await page.reload();
  await confirmButton.waitFor();
  await confirmButton.click();
  const laterDialog = page.getByRole('dialog', { name: `Tu membresía empieza el ${longDate(later)}` });
  await laterDialog.waitFor();
  assert.equal(
    (await laterDialog.locator('p').textContent()).trim(),
    'Si quieres empezar antes, escríbenos por WhatsApp.',
    'el aviso de una membresía que empieza más adelante no dice cómo pedir un inicio anterior',
  );
  assert.equal(
    await laterDialog.getByRole('link', { name: 'Escríbenos por WhatsApp' }).count(),
    1,
    'el aviso de una membresía que empieza más adelante no ofrece WhatsApp',
  );
  assert.equal(await confirmationsOf(), '0', 'tocar la marca con un pago futuro dejó una confirmación');
  await page.keyboard.press('Escape');
  await laterDialog.waitFor({ state: 'detached' });
  psql(`delete from public.paid_periods where member_id = '${userId}'`);
}

// Administrators have free access to classes: the same card and the same button as
// a member, with no paid period at all (the admin branch of the confirm_own policy,
// migration 20261022120000). The account is an administrator here and has no
// payment left, so the notice about the membership and the missing button of the
// member leg are what must NOT happen. The class is the first one of the day `classDay` gives,
// and the leg leaves no confirmation behind: the attendee list that follows
// confirms the same class with SQL.
async function adminFreeAccessLeg(page, userId) {
  const { weekday, dayName, classDate } = classDay();
  const firstClass = firstClassOn(classDate, weekday);
  const {
    card, confirmButton, cancelButton, caption,
  } = firstCardOf(page, dayName);
  const rowsOfClass = () => psql(
    'select count(*) from public.attendance_confirmations '
    + `where member_id = '${userId}' and class_date = '${classDate}' `
    + `and start_time = '${firstClass.startTime}'`,
  );

  console.log('Abriendo los horarios como administrador, sin ningún pago: se puede confirmar...');
  assert.equal(periodsOf(userId), '', 'la cuenta de prueba tiene pagos: el administrador debe probarlo sin ninguno');
  assert.equal(rowsOfClass(), '0', 'la clase ya está confirmada: el administrador debe confirmarla desde la página');
  const ownRows = nextRequest(page, 'GET', 'attendance_confirmations');
  await page.goto(`${SITE}/schedules`);
  await page.getByRole('heading', { level: 1, name: 'Horarios' }).waitFor();
  await expectFirstClass(card, firstClass);
  await confirmButton.waitFor();
  await card.getByText(`Próxima clase: ${longDate(classDate)}`, { exact: true }).waitFor();
  assert.equal(await checkIcon(confirmButton).count(), 1, 'la marca del administrador no es un check');
  await expectLegend(page, 'el administrador');
  // The toggle is there, so the data was read: the notice that is not there is not
  // simply one that has not come yet.
  assert.equal(
    await page.getByText(/Tu membresía/).count(),
    0,
    'un administrador sin pagos ve que su membresía no está activa',
  );
  assert.equal(
    await page.getByRole('link', { name: 'Escríbenos por WhatsApp' }).count(),
    0,
    'un administrador sin pagos ve el enlace de WhatsApp para matricularse',
  );
  // An administrator's policy reads everyone's rows, so the own-rows filter of the
  // page is what keeps the cards to the administrator's own confirmations.
  const read = await ownRows;
  assert.equal(read.status(), 200, 'la lectura de las confirmaciones propias no dio 200');
  assert.equal(
    new URL(read.url()).searchParams.get('member_id'),
    `eq.${userId}`,
    'la página del administrador no filtra sus confirmaciones por su propio id',
  );

  console.log('Confirmando la asistencia como administrador (la base debe dejarla pasar)...');
  await confirmButton.click();
  try {
    await cancelButton.waitFor();
  } catch {
    throw new Error(
      `la confirmación del administrador sin pagos no se completó${await visibleAlerts(page)}`,
    );
  }
  await caption.waitFor();
  assert.equal(await crossIcon(cancelButton).count(), 1, 'el botón de cancelar del administrador no muestra una equis');
  assert.equal(await membershipDialog(page).count(), 0, 'a un administrador se le pidió matricularse');
  assert.equal(rowsOfClass(), '1', 'la confirmación del administrador no quedó en la base');
  assert.equal(
    psql(
      'select (starts_at > now())::text from public.attendance_confirmations '
      + `where member_id = '${userId}' and class_date = '${classDate}' `
      + `and start_time = '${firstClass.startTime}'`,
    ),
    'true',
    'la fila del administrador no tiene un starts_at futuro',
  );

  console.log('Recargando: la confirmación del administrador sigue...');
  await page.reload();
  await cancelButton.waitFor();
  await caption.waitFor();
  assert.equal(await confirmButton.count(), 0, 'tras recargar, la clase confirmada ofrece confirmar');

  console.log('Cancelando la asistencia como administrador...');
  await cancelButton.click();
  await confirmButton.waitFor();
  assert.equal(rowsOfClass(), '0', 'la cancelación del administrador no borró la fila');

  // Back to the admin area, where the attendee list starts from.
  await mainMenu(page).getByRole('link', { name: 'Admin', exact: true }).click();
  await page.waitForURL(`${SITE}/admin/people`);
  await page.getByRole('heading', { level: 2, name: 'Personas' }).waitFor();
}

// Rows per request of the administrator's list (ADMIN_PAGE_SIZE of
// src/features/attendance/adapters/attendanceAdapter.js), and enough extra
// confirmations to make the list need a second request.
const ATTENDANCE_PAGE_SIZE = 500;
const EXTRA_CONFIRMATIONS = ATTENDANCE_PAGE_SIZE + 20;

// A class time that the schedule never holds, for a confirmation that matches no
// class.
const OFF_SCHEDULE_START = '23:30';
const OFF_SCHEDULE_END = '23:45';

const sqlText = (value) => `'${value.replaceAll("'", "''")}'`;

// Writes a confirmation of the test account; the database fills in starts_at.
function confirmWithSql(userId, confirmation) {
  psql(
    'insert into public.attendance_confirmations '
    + '(member_id, class_date, start_time, end_time, genre_id, room_key, genre_name, room_label) '
    + `values ('${userId}', '${confirmation.classDate}', '${confirmation.startTime}', `
    + `'${confirmation.endTime}', ${sqlText(confirmation.genreId)}, `
    + `${sqlText(confirmation.roomKey)}, ${sqlText(confirmation.genreName)}, `
    + `${sqlText(confirmation.roomLabel)})`,
  );
}

// How the attendee list writes where and when a stored class was.
const occurrenceLine = ({
  classDate, startTime, endTime, roomLabel,
}) => `${longDate(classDate)} · ${startTime} a ${endTime} · ${roomLabel}`;

// The line of a class in the list of the focused day, which chooses it: found by its
// name and its times.
const classLine = (page, confirmation) => page
  .getByRole('list', { name: 'Clases' })
  .getByRole('link')
  .filter({ has: page.getByText(confirmation.genreName, { exact: true }) })
  .filter({ hasText: `${confirmation.startTime} a ${confirmation.endTime}` });

// The chosen class beside the list, with its names: a region named by the class and
// headed by its date, times and room as the page writes them.
const classCard = (page, confirmation) => page
  .getByRole('region', { name: confirmation.genreName, exact: true })
  .filter({ has: page.getByText(occurrenceLine(confirmation), { exact: true }) });

// The day of a class, picked in the strip of days of the focused view (the page
// opens focused on today, and keeps the picked day in its address across a reload).
const focusDay = (page, isoDate) => page
  .getByRole('navigation', { name: 'Días' })
  .getByRole('link', { name: dayLabel(isoDate), exact: true })
  .click();

// The search of the focused day, which keeps the classes and the names that match.
const searchAttendance = (page, text) => page
  .getByRole('searchbox', { name: 'Buscar miembro o clase' })
  .fill(text);

// The answers that the page gets to a GET of a table from now until `stop()`.
function watchReads(page, table) {
  const answers = [];
  const onResponse = (response) => {
    if (response.url().includes(`/rest/v1/${table}`) && response.request().method() === 'GET') {
      answers.push(response);
    }
  };
  page.on('response', onResponse);
  return { answers, stop: () => page.off('response', onResponse) };
}

// What the two steps of the attendee list share: the window of days the page
// reads, the class confirmed (the first one of the day `classDay` gives) and the
// confirmation that matches no class, and where each one shows on the page.
function attendanceScene(page, userId) {
  const { today, weekday, classDate } = classDay();
  const confirmed = { classDate, ...firstClassOn(classDate, weekday) };
  assert.ok(
    !scheduleHasStart(today, addDays(today, 7), OFF_SCHEDULE_START),
    `el horario ya tiene una clase a las ${OFF_SCHEDULE_START}: hace falta otra hora fuera del horario`,
  );
  const card = classCard(page, confirmed);

  return {
    userId,
    today,
    lastDay: addDays(today, 7),
    confirmed,
    // The same genre and room at a time that is never in the schedule, two days on.
    offSchedule: {
      ...confirmed,
      classDate: addDays(today, 2),
      startTime: OFF_SCHEDULE_START,
      endTime: OFF_SCHEDULE_END,
    },
    mismatch: page.getByRole('region', { name: 'Clases que cambiaron: a quién avisar' }),
    // The day of the class, searched for the member's name, then the class chosen by
    // its line, shows the class with its names.
    showMember: async () => {
      await focusDay(page, confirmed.classDate);
      await searchAttendance(page, NAME);
      await classLine(page, confirmed).click();
      await card.waitFor();
    },
    // The names of the chosen class, named by the class.
    namesInCard: () => card
      .getByRole('list', { name: confirmed.genreName, exact: true })
      .getByRole('listitem')
      .allTextContents(),
    // Nothing failed on the page, and nothing of the member but the name is shown.
    expectNoFailure: async (step) => {
      assert.equal(
        await page.getByRole('alert').filter({ hasText: 'No pudimos' }).count(),
        0,
        `${step}: la página no pudo mostrar la asistencia${await visibleAlerts(page)}`,
      );
      assert.equal(
        (await page.content()).includes(EMAIL),
        false,
        `${step}: la lista de asistencia muestra el correo de un miembro`,
      );
    },
  };
}

// A confirmed class of the schedule: the page lists the member by name under it,
// and asks the database for exactly what it needs.
async function listConfirmedClass(page, scene) {
  const {
    userId, today, lastDay, confirmed, showMember, mismatch, namesInCard, expectNoFailure,
  } = scene;

  console.log('Confirmando una clase del horario con SQL y abriendo "Asistencia"...');
  confirmWithSql(userId, confirmed);
  // Only the row of this class: another leg's confirmations are not this check's.
  assert.equal(
    psql(
      "select start_time::text || '|' || end_time::text from public.attendance_confirmations "
      + `where member_id = '${userId}' and class_date = '${confirmed.classDate}' `
      + `and start_time = '${confirmed.startTime}'`,
    ),
    `${confirmed.startTime}:00|${confirmed.endTime}:00`,
    'la base no guardó las horas de la clase como HH:MM:SS con segundos en cero',
  );
  const firstReads = watchReads(page, 'attendance_confirmations');
  await page
    .getByRole('navigation', { name: 'Secciones de administración' })
    .getByRole('link', { name: 'Asistencia' })
    .click();
  await page.waitForURL(`${SITE}/admin/attendance`);
  await page.getByRole('heading', { level: 2, name: 'Asistencia' }).waitFor();
  try {
    await showMember();
  } catch {
    throw new Error(
      'la clase confirmada no apareció con su nombre y su fecha en la lista de asistencia '
      + '(¿la clave de su sala difiere de la de la página, o la hora HH:MM:SS no se normalizó?)'
      + `${await visibleAlerts(page)}`,
    );
  }
  await page.waitForLoadState('networkidle');
  firstReads.stop();

  // What the real PostgREST was asked, and what it answered.
  assert.equal(firstReads.answers.length, 1, 'la lista de asistencia no se leyó exactamente una vez');
  const [firstRead] = firstReads.answers;
  assert.equal(firstRead.status(), 200, 'la lectura de la asistencia no dio 200');
  const firstUrl = new URL(firstRead.url());
  assert.deepEqual(
    firstUrl.searchParams.getAll('class_date'),
    [`gte.${today}`, `lte.${lastDay}`],
    'la lectura no pide desde hoy hasta dentro de siete días',
  );
  assert.equal(firstUrl.searchParams.get('order'), 'id.asc');
  assert.equal(firstUrl.searchParams.get('limit'), String(ATTENDANCE_PAGE_SIZE));
  assert.ok(
    firstUrl.searchParams.get('select')?.includes('profiles(full_name)'),
    'la lectura no pide el nombre del miembro con profiles(full_name)',
  );
  assert.equal(firstUrl.searchParams.has('id'), false, 'la primera página ya trae un cursor');
  assert.equal(
    firstUrl.searchParams.has('member_id'),
    false,
    'la lectura del administrador filtra por miembro',
  );
  // The database prints a time as HH:MM:SS and embeds the profile as an object.
  const ownRow = (await firstRead.json()).find((row) => row.member_id === userId);
  assert.ok(ownRow, 'la respuesta no trae la confirmación de la cuenta de prueba');
  assert.equal(ownRow.start_time, `${confirmed.startTime}:00`, 'PostgREST no dio la hora como HH:MM:SS');
  assert.equal(ownRow.profiles?.full_name, NAME, 'PostgREST no trajo el nombre con el embed profiles');

  // What the administrator sees.
  assert.ok(
    (await namesInCard()).includes(NAME),
    `la clase no lista a ${NAME} (¿la hora HH:MM:SS no se normalizó?)`,
  );
  assert.equal(
    await mismatch.getByText(NAME, { exact: true }).count(),
    0,
    'una confirmación del horario aparece en "Clases que cambiaron: a quién avisar"',
  );
  await expectNoFailure('con una clase confirmada');
}

// More confirmations than a page holds, one of them for a class that is not in the
// schedule: the page reads them in pages by the primary key, none twice and none
// missing, and shows the one that matches no class under its own title.
async function listInTwoPages(page, scene) {
  const {
    userId, today, lastDay, offSchedule, showMember, mismatch, namesInCard, expectNoFailure,
  } = scene;

  console.log(
    `Agregando con SQL una confirmación fuera del horario y ${EXTRA_CONFIRMATIONS} más `
    + `(la lista pasa de las ${ATTENDANCE_PAGE_SIZE} filas de una página)...`,
  );
  confirmWithSql(userId, offSchedule);
  psql(
    'insert into public.attendance_confirmations '
    + '(member_id, class_date, start_time, end_time, genre_id, room_key, genre_name, room_label) '
    + `select '${userId}'::uuid, '${addDays(today, 3)}'::date, `
    + "time '00:00' + n * interval '1 minute', time '00:01' + n * interval '1 minute', "
    + "'e2e-relleno', 'sala-1', 'Relleno E2E', 'Sala 1' "
    + `from generate_series(0, ${EXTRA_CONFIRMATIONS - 1}) as n`,
  );
  const inWindow = `class_date between '${today}' and '${lastDay}'`;
  const rowsInWindow = Number(
    psql(`select count(*) from public.attendance_confirmations where ${inWindow}`),
  );
  assert.ok(
    rowsInWindow > ATTENDANCE_PAGE_SIZE,
    'las filas insertadas no bastan para que la lista necesite una segunda página',
  );

  const pagedReads = watchReads(page, 'attendance_confirmations');
  await page.reload();
  await page.getByRole('heading', { level: 2, name: 'Asistencia' }).waitFor();
  await mismatch.waitFor();
  await page.waitForLoadState('networkidle');
  pagedReads.stop();

  // One request for each full page and one more for the rest, each one starting
  // after the last id of the page before, and together exactly the rows of the
  // database: none twice and none missing.
  const pages = pagedReads.answers;
  assert.equal(
    pages.length,
    Math.floor(rowsInWindow / ATTENDANCE_PAGE_SIZE) + 1,
    'la lista no se leyó en las páginas que corresponden',
  );
  const bodies = await Promise.all(pages.map((answer) => answer.json()));
  pages.forEach((answer, index) => {
    assert.equal(answer.status(), 200, `la página ${index + 1} de la asistencia no dio 200`);
    const { searchParams } = new URL(answer.url());
    assert.equal(searchParams.get('order'), 'id.asc');
    assert.equal(searchParams.get('limit'), String(ATTENDANCE_PAGE_SIZE));
    assert.equal(
      searchParams.get('id'),
      index === 0 ? null : `gt.${bodies[index - 1].at(-1).id}`,
      `la página ${index + 1} no empieza después del último id de la anterior`,
    );
  });
  assert.deepEqual(
    bodies.map((rows) => rows.length),
    [...pages.slice(1).map(() => ATTENDANCE_PAGE_SIZE), rowsInWindow % ATTENDANCE_PAGE_SIZE],
    'las páginas no tienen el tamaño esperado',
  );
  assert.equal(
    bodies.flat().map((row) => row.id).join(','),
    psql(
      "select coalesce(string_agg(id::text, ',' order by id), '') "
      + `from public.attendance_confirmations where ${inWindow}`,
    ),
    'las páginas no suman exactamente las filas de la base',
  );

  // What the administrator sees now: the class is where it was, and the
  // confirmations that match no class are under their own title, in the card of the
  // class they were for, each member a link to the member page.
  await showMember();
  assert.ok((await namesInCard()).includes(NAME), `la clase dejó de listar a ${NAME}`);
  const offRow = mismatch.getByRole('listitem').filter({ hasText: occurrenceLine(offSchedule) });
  await offRow.waitFor();
  assert.equal(await offRow.getByText(NAME, { exact: true }).count(), 1);
  assert.equal(await offRow.getByText(offSchedule.genreName, { exact: true }).count(), 1);
  // One link to the member page for each confirmation that matches no class.
  const mismatched = await mismatch.getByRole('link').count();
  assert.ok(
    mismatched >= EXTRA_CONFIRMATIONS + 1,
    `la sección de lo que ya no coincide muestra ${mismatched} confirmaciones y faltan algunas`,
  );
  await expectNoFailure('con la lista en dos páginas');
}

// The attendee list of the admin area, against the real PostgREST. The
// confirmations are written with SQL, as the postgres role: they stand for what
// members confirmed from the schedule, so what the leg proves is what the
// administrator then reads and sees (the embed with the name of the member, the
// reading in pages by the primary key, the times the database prints as HH:MM:SS,
// and the confirmations that no longer match the schedule).
async function adminAttendance(page, userId) {
  const scene = attendanceScene(page, userId);
  await listConfirmedClass(page, scene);
  await listInTwoPages(page, scene);
}

// An account that stops being an administrator: the attendance page is the
// not-found page, the menu has no "Admin", and nothing is asked of the database.
async function adminDemotion(page) {
  console.log('Quitando el rol de administrador con SQL y abriendo "Asistencia" otra vez...');
  const userId = testUserId('antes de quitarle el rol de administrador');
  psql(`update public.profiles set is_admin = false where id = '${userId}'`);
  assert.equal(
    psql(`select is_admin::text from public.profiles where id = '${userId}'`),
    'false',
    'la base no quitó el rol de administrador a la cuenta de prueba',
  );

  const reads = watchReads(page, 'attendance_confirmations');
  // A new load of the page: the profile loads once per session.
  await page.goto(`${SITE}/admin/attendance`);
  await page.getByRole('heading', { level: 1, name: 'No encontramos esta página' }).waitFor();
  await mainMenu(page).getByRole('link', { name: 'Mi cuenta' }).waitFor();
  await page.waitForLoadState('networkidle');
  reads.stop();

  assert.equal(
    await page.getByRole('heading', { level: 1, name: 'Administración' }).count(),
    0,
    'la administración se mostró a quien dejó de ser administrador',
  );
  assert.equal(
    await page.getByRole('heading', { level: 2, name: 'Asistencia' }).count(),
    0,
    'la lista de asistencia se mostró a quien dejó de ser administrador',
  );
  assert.equal(
    await mainMenu(page).getByRole('link', { name: 'Admin', exact: true }).count(),
    0,
    'el menú sigue ofreciendo "Admin" a quien dejó de ser administrador',
  );
  assert.equal(
    reads.answers.length,
    0,
    'la página pidió la asistencia a quien dejó de ser administrador',
  );
}

async function adminLeg(page) {
  const userId = testUserId('antes de la administración');

  await adminAccess(page);
  await adminMemberPage(page, userId);
  await onLimaDay('los pagos', () => adminPayments(page, userId));
  await onLimaDay('el aviso del latido', () => adminNotice(page));
  await onLimaDay('la asistencia del administrador', () => adminFreeAccessLeg(page, userId));
  await onLimaDay('la lista de asistencia', () => adminAttendance(page, userId));

  console.log('Volviendo al inicio desde la administración...');
  // The admin layout has no public header: its menu leads back to the site.
  await page.getByRole('link', { name: 'Volver al sitio' }).click();
  await expectHome(page, 'la vuelta al inicio desde la administración');

  await adminDemotion(page);
}

async function accountLeg(page) {
  console.log('Comprobando el menú de un miembro con sesión...');
  await mainMenu(page).getByRole('link', { name: 'Mi cuenta' }).waitFor();
  assert.equal(
    await mainMenu(page).getByRole('link', { name: 'Ingresar' }).count(),
    0,
    'el menú ofrece "Ingresar" a un miembro que ya ingresó',
  );

  console.log('Abriendo la página de la cuenta...');
  await mainMenu(page).getByRole('link', { name: 'Mi cuenta' }).click();
  await page.waitForURL(`${SITE}/account`);
  await page.getByRole('heading', { level: 1, name: 'Mi cuenta' }).waitFor();
  await page.getByText(NAME, { exact: true }).waitFor();
  await page.getByText(EMAIL, { exact: true }).waitFor();
  await page.getByText(`Aceptaste el aviso de privacidad versión ${NOTICE_VERSION} el `).waitFor();

  console.log('Cerrando la sesión de este dispositivo...');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expectHome(page, 'el cierre de sesión');
  await mainMenu(page).getByRole('link', { name: 'Ingresar' }).waitFor();
  assert.equal(
    await mainMenu(page).getByRole('link', { name: 'Mi cuenta' }).count(),
    0,
    'el menú sigue ofreciendo "Mi cuenta" después de cerrar la sesión',
  );
  assert.equal(
    await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY),
    null,
    'cerrar la sesión no borró la sesión guardada',
  );

  console.log('Ingresando otra vez desde el menú y volviendo a la cuenta...');
  await mainMenu(page).getByRole('link', { name: 'Ingresar' }).click();
  await page.getByRole('heading', { level: 1, name: 'Ingresar' }).waitFor();
  await page.getByLabel('Correo', { exact: true }).fill(EMAIL);
  await page.getByLabel('Contraseña', { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expectHome(page, 'el ingreso desde el menú');
  await mainMenu(page).getByRole('link', { name: 'Mi cuenta' }).click();
  await page.getByRole('heading', { level: 1, name: 'Mi cuenta' }).waitFor();

  const userId = testUserId('antes de eliminarla');

  console.log('Eliminando la cuenta con su confirmación...');
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click();
  await page.getByRole('button', { name: 'Sí, eliminar mi cuenta' }).click();
  try {
    await page.getByText('Tu cuenta fue eliminada.').waitFor();
  } catch {
    throw new Error(`no apareció el aviso de la cuenta eliminada${await visibleAlerts(page)}`);
  }
  await page.getByRole('link', { name: 'Ir al inicio' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/account', 'la página salió de la cuenta eliminada');

  console.log('Comprobando que la cuenta y su perfil ya no están en la base...');
  assert.equal(
    psql(`select count(*) from auth.users where id = '${userId}'`),
    '0',
    'la cuenta sigue en auth.users después de eliminarla',
  );
  assert.equal(
    psql(`select count(*) from public.profiles where id = '${userId}'`),
    '0',
    'el perfil sigue en la base después de eliminar la cuenta',
  );

  console.log('Comprobando que ya no se puede ingresar con esa cuenta...');
  await page.goto(`${SITE}/login`);
  await page.getByLabel('Correo', { exact: true }).fill(EMAIL);
  await page.getByLabel('Contraseña', { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.getByRole('alert').filter({ hasText: 'Correo o contraseña incorrectos.' }).waitFor();
}

// Puts public.ops_heartbeat back as the admin leg found it: the row it had, to
// the microsecond, or no row if it had none. Nothing is done if the leg never got
// to change it.
function restoreHeartbeat(problems) {
  if (savedHeartbeat === null) {
    return;
  }
  try {
    psql(
      savedHeartbeat === ''
        ? 'delete from public.ops_heartbeat where id = 1'
        : 'insert into public.ops_heartbeat (id, last_ping_at) '
          + `values (1, '${savedHeartbeat}') `
          + 'on conflict (id) do update set last_ping_at = excluded.last_ping_at',
    );
    if (heartbeatNow() !== savedHeartbeat) {
      problems.push('no pude dejar public.ops_heartbeat como estaba antes de la prueba.');
    }
  } catch (cause) {
    problems.push(`no pude restaurar public.ops_heartbeat: ${cause.message}`);
  }
}

// Removes exactly the account this run created (its profile and its payments go
// with it, by cascade) and its emails, puts the heartbeat back, and says so if it
// could not. The account leg may have deleted the account already: that is not a
// problem, only an account that is still there afterwards is.
async function cleanUp(problems) {
  try {
    psql(`delete from auth.users where email = '${EMAIL}'`);
    const left = psql(`select count(*) from auth.users where email = '${EMAIL}'`);
    if (left !== '0') {
      problems.push(`no pude borrar la cuenta de prueba ${EMAIL} de la base local.`);
    }
  } catch (cause) {
    problems.push(`no pude borrar la cuenta de prueba ${EMAIL}: ${cause.message}`);
  }
  restoreHeartbeat(problems);
  try {
    const ids = (await messagesTo(EMAIL)).map((message) => message.ID);
    if (ids.length) {
      await mailpit('/api/v1/messages', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ IDs: ids }),
      });
    }
  } catch (cause) {
    problems.push(`no pude borrar los correos de prueba de Mailpit: ${cause.message}`);
  }
}

async function main() {
  if (!(await isUp(`${API_URL}/auth/v1/health`)) || !(await isUp(`${MAILPIT_URL}/api/v1/info`))) {
    console.error(
      `El stack local de Supabase no responde (la API en ${API_URL} o Mailpit en ${MAILPIT_URL}).\n`
      + `Inícialo con: npx --yes ${SUPABASE_CLI} start -x vector`,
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

  const outDir = mkdtempSync(join(tmpdir(), 'el-auth-e2e-'));
  const env = {
    VITE_SUPABASE_URL: API_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: null,
    // Pinned, so that a local env file cannot change what the notice does.
    VITE_KEEPALIVE_ALERT_DAYS: '3',
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  const violations = [];
  const problems = [];
  let server = null;
  let browser = null;

  try {
    env.VITE_SUPABASE_PUBLISHABLE_KEY = readPublishableKey();
    assert.ok(NOTICE_VERSION, 'no encontré CURRENT_NOTICE_VERSION en noticeVersion.js');
    // The Lima day that every leg works with, read before anything is built or browsed.
    limaToday();

    // vite.config.js and the client bundle both read these from process.env,
    // where they win over any .env file, so the build is exactly this one.
    Object.assign(process.env, env);
    console.log('Construyendo el sitio contra el stack local...');
    await build({
      root: repoRoot,
      logLevel: 'warn',
      build: { outDir, emptyOutDir: true },
    });

    server = await preview({
      root: repoRoot,
      logLevel: 'warn',
      build: { outDir },
      preview: { port: PORT, strictPort: true },
    });

    browser = await chromium.launch();
    const { page } = await openContext(browser, violations, problems);
    await signUp(page);
    await confirmByEmail(page);
    await signInAgain(page);
    await resetPassword(page);
    await onLimaDay('la asistencia en los horarios', () => memberAttendanceLeg(page));
    await adminLeg(page);
    await accountLeg(page);
  } catch (cause) {
    problems.push(cause.message);
    // The failure that the midnight message replaced is not lost: it follows it.
    if (cause.cause instanceof Error) {
      problems.push(`el fallo original: ${cause.cause.message}`);
    }
  } finally {
    // Whatever the journey reached before it stopped, a violation counts.
    violations.forEach((violation) => problems.push(`violación de la política: ${violation}`));
    Object.entries(previous).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    // The account and its emails go first, while the stack is surely up; a
    // failure of the teardown below is not this run's verdict either.
    await cleanUp(problems);
    try {
      if (browser) await browser.close();
      if (server) await server.close();
    } catch (cause) {
      console.error(`No pude cerrar el navegador o el servidor: ${cause.message}`);
    }
    rmSync(outDir, { recursive: true, force: true });
  }

  if (problems.length) {
    console.error(`\nEl registro real falló (${problems.length} problema(s)):`);
    problems.forEach((problem) => console.error(`  - ${problem}`));
    process.exitCode = 1;
    return;
  }

  console.log(
    '\nEl registro real funciona: cuenta creada, correo confirmado con el botón, consentimiento '
    + 'guardado, enlace usado rechazado, ingreso con la contraseña, contraseña restablecida con '
    + 'el correo de recuperación, asistencia en los horarios (inactiva, confirmada, cancelada, '
    + 'vencida), administración (directorio, pagos registrados, corregidos, rechazados por '
    + 'cruce y encontrados borrados, aviso del latido y su restauración, asistencia del '
    + 'administrador sin ningún pago, lista de asistencia '
    + 'con una clase, en dos páginas y con lo que ya no coincide con el horario, y sin ella '
    + 'para quien deja de ser administrador), página de la cuenta, cierre de sesión, cuenta '
    + 'eliminada y ninguna violación de la política de seguridad.',
  );
}

await main();
