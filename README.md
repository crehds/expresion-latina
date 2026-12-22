# Expresión Latina

Mobile-first web app for a dance academy: visitors check the week's class
schedule, browse dance genres and teachers, and find the studio.

## Stack

- React 18.2, class components in pages, function components in leaves
- react-router-dom 6, routes lazy-loaded in `src/App.jsx`
- Vite for the build, Vitest for the tests
- Plain CSS, one file per component under a local `css/` folder; shared
  tokens in `src/styles/`
- Deployed on Vercel, which builds and publishes on every push

## Setup

```bash
npm ci
npm run dev
```

Verified on Node 24.21.0 and npm 11.

## Scripts

| Script                    | What it does                                                                 |
| ------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`             | Dev server on http://localhost:3000                                          |
| `npm run build`           | Production bundle into `build/`                                              |
| `npm run preview`         | Serves the built bundle locally                                              |
| `npm test`                | App tests, once                                                              |
| `npm run test:watch`      | App tests in watch mode                                                      |
| `npm run test:db`         | Database tests on the local Supabase stack (needs Docker; erases local data) |
| `npm run test:db-scripts` | Tests for the helper scripts in `scripts/db`                                 |

## Seeing the layout

Tests render through jsdom, which has no layout engine, so nothing in the test
suite can tell you whether the schedule columns or the day chips actually look
right. `npm run screenshot` drives the running dev server in a real browser,
captures 360px and 1280px, and fails on a console error or a page that scrolls
sideways.

It needs Chromium once, installed under `node_modules` rather than the shared
user-level cache so it uninstalls with the folder:

```bash
PLAYWRIGHT_BROWSERS_PATH=0 npx playwright install chromium
```

Then, with `npm run dev` already running in another terminal:

```bash
PLAYWRIGHT_BROWSERS_PATH=0 npm run screenshot -- http://localhost:3000/schedules
```

The same variable is required when running, not only when installing — without
it Playwright looks in the user cache and reports the browser as missing.

## Where the content is edited

The admin edits the academy's content on the site itself, under "Administración",
and it is published as soon as it is saved: no file of this repository changes and
nothing is deployed. Only the fixed texts of the pages (headings, the privacy
notice) are in the code.

| What                                                   | Screen                                                 |
| ------------------------------------------------------ | ------------------------------------------------------ |
| Name, WhatsApp, address, map and social networks       | Datos del estudio (`/admin/studio`)                    |
| Schedule, courses and their prices                     | Cursos (`/admin/courses`), Paquetes and Clases sueltas |
| Dance styles                                           | Géneros (`/admin/genres`)                              |
| Teachers: their data and their photo                   | Profesores (`/admin/teachers`)                         |
| Videos: YouTube links, and the order they are shown in | Videos (`/admin/videos`)                               |
| "Lo que dicen": what people say about the academy      | Reseñas (`/admin/reviews`)                             |
| Home page posters                                      | Novedades (`/admin/news`)                              |
| Days without classes                                   | Feriados (`/admin/holidays`)                           |

The first four videos and the first teachers' photos are still files of this
repository (`src/assets/videos`, `src/assets/images/teachers`), named by their rows
in the database. Such a video can be renamed, moved or removed on its screen, but
a new one is always a YouTube link; a photo uploaded for a teacher takes the place
of the file. The tables and the buckets are described in
[`supabase/README.md`](supabase/README.md).

## Home page posters

The "Novedades" carousel on the home page shows the posters the admin publishes
on the Novedades screen (`/admin/news`): each one an image, an optional
description that is its alternative text ("Afiche de la academia" without one),
and the days it shows ("Mostrar desde", and an optional
"Mostrar hasta"). The rows live in the `news` table and the images in the public
`news` Storage bucket (JPG, PNG or WebP up to 5 MB); only the admin writes either.
Visitors read only the posters visible today in Lima, so a scheduled poster stays
hidden until its first day. With none visible, the section is left out.

> Production builds ship a Content-Security-Policy whose `img-src` allows
> `'self'`, `data:` and the Supabase origin, where the poster images live. An
> image from any other host is blocked: see `src/shared/security/csp.js`.

> Vite only exposes variables prefixed with `VITE_`, and it
> inlines them into the bundle at build time. They are public once deployed,
> so never put a secret there.

## Deploying

Vercel builds and publishes on every push. There is no deploy script to run.

The site is served from the **root** of its domain, so the build must emit
root-relative asset paths. That happens by default: `package.json` deliberately
carries no `homepage` field, and `base` in `vite.config.js` is `/`.

Do not change either without changing the host to match. A base path the host
does not serve from produces a blank page: the browser requests
`/some-prefix/assets/index-abc123.js`, the host has no such file, and the
module script and `manifest.json` come back as 404s in the network tab and in
Vercel's logs. The app never starts, so nothing else is reported. That is the
signature of a base-path mismatch, not of a broken bundle. (A host with a
catch-all fallback would instead answer with `index.html` and the console would
show `Uncaught SyntaxError: Unexpected token '<'`.)

Client-side routes work because `vercel.json` rewrites them to `index.html`.
The rule skips `/assets/` and every path containing a dot, so a missing file
(for example a hashed chunk requested by a tab opened before a redeploy) stays
a 404 instead of becoming an HTML page that the browser refuses as a script.
Vercel's Vite preset does not add the rewrite on its own, so deep links break
without it. Client routes must therefore never contain a dot.

### Node version

The build needs Node 24, set in the Vercel project settings; older defaults
fail.

Locally, `.node-version` pins Node 24 too; fnm set up with `--use-on-cd`
switches to it on entering the repo. Run npm under Node 24: the npm 10 that
ships with Node 22 drops the `libc` fields from `package-lock.json`, after
which Linux installs fetch both the glibc and musl builds of the native
packages.

### Post-deploy checklist

Unit tests cannot catch a base-path mismatch, so check by hand after a deploy:

- [ ] The site loads with styles and images, and the console is clean
- [ ] Open `/schedules` **directly** in the address bar, not via in-app
      navigation
- [ ] Reload while on a sub-route
- [ ] Repeat on a real phone, not just device emulation

## Line endings

`.gitattributes` pins `eol=lf` for all text files. `eslint-config-airbnb`
enforces `linebreak-style: unix`, so a Windows checkout with
`core.autocrlf=true` would otherwise fail lint on every source file.

Note that Vite does not lint during the build, unlike the previous toolchain:
`npm run build` will happily bundle code that fails lint. The pre-commit hook
is what catches it now, so do not bypass it with `--no-verify` casually.

If you have an existing clone with CRLF files:

```bash
git rm --cached -r .
git reset --hard
```
