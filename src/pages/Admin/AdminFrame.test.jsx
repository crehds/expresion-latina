import { readFileSync } from 'node:fs';
import {
  act, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import {
  Link, MemoryRouter, Route, Routes,
} from 'react-router-dom';

import AdminPage from '../../components/AdminPage/AdminPage';
import BackendContext from '../../shared/backend/BackendContext';
import AdminFrame from './AdminFrame';

function renderFrame(path = '/admin/people', services = null) {
  return render(
    <BackendContext.Provider value={{ enabled: services !== null, services }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AdminFrame />}>
            <Route
              path="/admin/people"
              element={(
                <>
                  <h2>members page</h2>
                  <Link to="/admin/people/member-1">open a member</Link>
                </>
              )}
            />
            <Route path="/admin/people/:memberId" element={<h2>member page</h2>} />
            <Route path="/admin/attendance" element={<h2>attendance page</h2>} />
            <Route path="/admin/rentals/*" element={<h2>rentals page</h2>} />
            <Route path="/admin/renters" element={<h2>renters page</h2>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
}

const subNavigation = () => screen.getByRole('navigation', { name: 'Secciones de administración' });

describe('AdminFrame', () => {
  it('gives every admin page one main landmark and one level 1 heading', () => {
    renderFrame();

    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Administración' })).toBeInTheDocument();
  });

  it('renders the page of the current route inside the frame', () => {
    renderFrame('/admin/people/member-1');

    expect(within(screen.getByRole('main')).getByRole('heading', { level: 2, name: 'member page' }))
      .toBeInTheDocument();
    expect(screen.queryByText('members page')).not.toBeInTheDocument();
  });

  it('lists the admin pages that exist, and only those, in two groups', () => {
    renderFrame();

    const links = within(subNavigation()).getAllByRole('link');

    expect(links.map((link) => link.textContent)).toEqual([
      'Panel', 'Personas', 'Inscripciones', 'Asistencia', 'Clases sueltas', 'Cursos', 'Paquetes', 'Profesores', 'Pagos a profesores', 'Géneros', 'Feriados', 'Novedades', 'Videos', 'Reseñas', 'Datos del estudio',
      'Calendario', 'Lista', 'Arrendatarios', 'Tarifas',
      'Volver al sitio',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/admin',
      '/admin/people',
      '/admin/subscriptions',
      '/admin/attendance',
      '/admin/single-classes',
      '/admin/courses',
      '/admin/packages',
      '/admin/teachers',
      '/admin/teacher-payments',
      '/admin/genres',
      '/admin/holidays',
      '/admin/news',
      '/admin/videos',
      '/admin/reviews',
      '/admin/studio',
      '/admin/rentals',
      '/admin/rentals/list',
      '/admin/renters',
      '/admin/rentals/rates',
      '/',
    ]);
  });

  it('leaves the public site through a link at the end of the menu', () => {
    renderFrame();

    const links = within(subNavigation()).getAllByRole('link');
    expect(links[links.length - 1]).toHaveAccessibleName('Volver al sitio');
    expect(links[links.length - 1]).toHaveAttribute('href', '/');
    expect(links[links.length - 1]).not.toHaveAttribute('aria-current');
  });

  it('names each group, visibly and for assistive technology, inside the one navigation', () => {
    renderFrame();

    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    const groups = within(subNavigation()).getAllByRole('group');
    expect(groups.map((group) => group.getAttribute('aria-label') ?? group.getAttribute('aria-labelledby')))
      .not.toContain(null);
    const academy = within(subNavigation()).getByRole('group', { name: 'Academia' });
    const rentals = within(subNavigation()).getByRole('group', { name: 'Alquileres' });
    expect(within(academy).getAllByRole('link').map((link) => link.textContent))
      .toEqual(['Personas', 'Inscripciones', 'Asistencia', 'Clases sueltas', 'Cursos', 'Paquetes', 'Profesores', 'Pagos a profesores', 'Géneros', 'Feriados', 'Novedades', 'Videos', 'Reseñas', 'Datos del estudio']);
    expect(within(rentals).getAllByRole('link').map((link) => link.textContent))
      .toEqual(['Calendario', 'Lista', 'Arrendatarios', 'Tarifas']);
    expect(within(subNavigation()).getByText('Academia')).toBeInTheDocument();
    expect(within(subNavigation()).getByText('Alquileres')).toBeInTheDocument();
  });

  it.each([
    ['/admin/rentals', 'Calendario'],
    ['/admin/rentals/list', 'Lista'],
    ['/admin/renters', 'Arrendatarios'],
    ['/admin/rentals/rates', 'Tarifas'],
  ])('marks only the rentals entry of %s as the current page', (path, current) => {
    renderFrame(path);

    const rentals = within(subNavigation()).getByRole('group', { name: 'Alquileres' });
    expect(within(rentals).getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.textContent)).toEqual([current]);
    expect(within(subNavigation()).getAllByRole('link')
      .filter((link) => link.hasAttribute('aria-current'))).toHaveLength(1);
  });

  it('marks the attendance page, and only it, when that page is shown', () => {
    renderFrame('/admin/attendance');

    expect(within(subNavigation()).getByRole('link', { name: 'Asistencia' }))
      .toHaveAttribute('aria-current', 'page');
    expect(within(subNavigation()).getByRole('link', { name: 'Personas' }))
      .not.toHaveAttribute('aria-current');
  });

  it('marks the page being shown as the current one', () => {
    renderFrame();

    expect(within(subNavigation()).getByRole('link', { name: 'Personas' }))
      .toHaveAttribute('aria-current', 'page');
  });

  it('keeps the page marked on the pages under it', () => {
    renderFrame('/admin/people/member-1');

    expect(within(subNavigation()).getByRole('link', { name: 'Personas' }))
      .toHaveAttribute('aria-current', 'page');
  });

  describe('on a phone, where the menu is a drawer', () => {
    const opener = () => screen.getByRole('button', { name: 'Abrir el menú' });
    const closer = () => screen.getByRole('button', { name: 'Cerrar el menú' });
    const isOpen = () => opener().getAttribute('aria-expanded') === 'true';

    it('has a top bar with the button and the title, and starts closed', () => {
      renderFrame();

      expect(opener()).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByRole('heading', { level: 1, name: 'Administración' })).toBeInTheDocument();
    });

    it('opens from the button, moving focus to the close button', () => {
      renderFrame();

      fireEvent.click(opener());

      expect(isOpen()).toBe(true);
      expect(closer()).toHaveFocus();
    });

    it('closes with Esc and gives focus back to the button', () => {
      renderFrame();
      opener().focus();
      fireEvent.click(opener());

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(isOpen()).toBe(false);
      expect(opener()).toHaveFocus();
    });

    it('closes with its own close button', () => {
      renderFrame();
      fireEvent.click(opener());

      fireEvent.click(closer());

      expect(isOpen()).toBe(false);
    });

    it('closes with a click outside the menu', () => {
      const { container } = renderFrame();
      fireEvent.click(opener());

      fireEvent.click(container.querySelector('.admin-frame__scrim'));

      expect(isOpen()).toBe(false);
    });

    it('closes when a link is chosen, and the page changes', () => {
      renderFrame();
      fireEvent.click(opener());

      fireEvent.click(within(subNavigation()).getByRole('link', { name: 'Asistencia' }));

      expect(isOpen()).toBe(false);
      expect(screen.getByRole('heading', { level: 2, name: 'attendance page' })).toBeInTheDocument();
    });

    it('makes the page and the top bar inert while it is open', () => {
      renderFrame();
      expect(screen.getByRole('main')).not.toHaveAttribute('inert');

      fireEvent.click(opener());

      expect(screen.getByRole('main')).toHaveAttribute('inert', '');
      expect(opener().parentElement).toHaveAttribute('inert', '');
      expect(subNavigation().closest('[inert]')).toBeNull();
    });

    it('makes them reachable again when it closes', () => {
      renderFrame();
      fireEvent.click(opener());

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(screen.getByRole('main')).not.toHaveAttribute('inert');
      expect(opener().parentElement).not.toHaveAttribute('inert');
    });

    it('has the brand line at the top of the drawer, with the one level 1 heading in the bar', () => {
      const { container } = renderFrame();

      const head = container.querySelector('.admin-frame__side-head');
      expect(head).toHaveTextContent('Administración');
      expect(head.querySelector('h1')).toBeNull();
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    });

    it('closes the drawer when the window grows to the sidebar layout', () => {
      let listener;
      const original = window.matchMedia;
      window.matchMedia = (query) => ({
        matches: false,
        media: query,
        addEventListener: (_type, fn) => { listener = fn; },
        removeEventListener: () => {},
      });
      try {
        renderFrame();
        fireEvent.click(opener());
        expect(screen.getByRole('main')).toHaveAttribute('inert', '');

        act(() => listener({ matches: true }));

        expect(screen.getByRole('main')).not.toHaveAttribute('inert');
        expect(isOpen()).toBe(false);
      } finally {
        window.matchMedia = original;
      }
    });

    describe('where matchMedia is missing or partial', () => {
      const original = window.matchMedia;
      afterEach(() => { window.matchMedia = original; });

      it.each([
        ['is undefined', undefined],
        ['returns nothing', () => undefined],
        ['returns no addEventListener', () => ({ matches: false })],
      ])('still opens, and closes with Esc and the button, when matchMedia %s', (_name, value) => {
        window.matchMedia = value;
        renderFrame();

        fireEvent.click(opener());
        expect(isOpen()).toBe(true);
        expect(closer()).toHaveFocus();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(isOpen()).toBe(false);

        fireEvent.click(opener());
        fireEvent.click(closer());
        expect(isOpen()).toBe(false);
      });
    });

    it('leaves focus on the page when the window grows and the opener is no longer shown', () => {
      let listener;
      const original = window.matchMedia;
      window.matchMedia = () => ({
        matches: false,
        addEventListener: (_type, fn) => { listener = fn; },
        removeEventListener: () => {},
      });
      try {
        renderFrame();
        fireEvent.click(opener());
        // jsdom loads no CSS: stand in for the sidebar layout's `display: none`.
        opener().style.display = 'none';

        act(() => listener({ matches: true }));

        expect(screen.getByRole('main')).not.toHaveAttribute('inert');
        expect(screen.getByRole('main')).toHaveFocus();
      } finally {
        window.matchMedia = original;
      }
    });

    it('ignores Esc while it is closed', () => {
      renderFrame();

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(isOpen()).toBe(false);
    });

    it('draws the menu button as an icon, named "Abrir el menú"', () => {
      renderFrame();

      expect(opener()).toHaveTextContent(/^$/);
      expect(opener().querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    });
  });

  // Each page's own top bar, as the phone mockups draw it (odd/tasks/d4-follow-ups S8).
  describe('the top bar of the page on a phone', () => {
    const original = window.matchMedia;
    afterEach(() => { window.matchMedia = original; });

    // Answers the phone query with `phone`; `change(next)` fires its listeners.
    const stubPhone = (phone) => {
      const listeners = new Set();
      window.matchMedia = (query) => ({
        matches: query === '(max-width: 899.98px)' ? phone : false,
        media: query,
        addEventListener: (_type, fn) => listeners.add(fn),
        removeEventListener: (_type, fn) => listeners.delete(fn),
      });
      return (next) => act(() => listeners.forEach((fn) => fn({ matches: next })));
    };

    const renderPage = (page, path = '/admin/people') => render(
      <BackendContext.Provider value={{ enabled: false, services: null }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AdminFrame />}>
              <Route path={path} element={page} />
            </Route>
          </Routes>
        </MemoryRouter>
      </BackendContext.Provider>,
    );
    const bar = () => screen.getByRole('button', { name: 'Abrir el menú' }).parentElement;
    const PEOPLE = (
      <AdminPage title="Personas" description="21 personas" actions={<button type="button">Nueva persona</button>}>
        <p>la lista</p>
      </AdminPage>
    );

    it('shows the page\'s title, its subtitle and its action in the bar', () => {
      stubPhone(true);
      renderPage(PEOPLE);

      expect(within(bar()).getByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
      expect(within(bar()).getByText('21 personas')).toBeInTheDocument();
      expect(within(bar()).getByRole('button', { name: 'Nueva persona' })).toBeInTheDocument();
      expect(within(screen.getByRole('main')).getByRole('region', { name: 'Personas' })).toHaveTextContent('la lista');
      expect(within(screen.getByRole('main')).queryByRole('heading')).not.toBeInTheDocument();
    });

    it('keeps the page\'s heading in the page on a wide screen, and follows the width', () => {
      const change = stubPhone(false);
      renderPage(PEOPLE);

      expect(within(screen.getByRole('main')).getByRole('heading', { level: 2, name: 'Personas' })).toBeInTheDocument();
      expect(within(bar()).queryByText('Personas')).not.toBeInTheDocument();

      change(true);
      expect(within(bar()).getByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
      change(false);
      expect(within(bar()).queryByText('Personas')).not.toBeInTheDocument();
      expect(within(screen.getByRole('main')).getByRole('heading', { level: 2, name: 'Personas' })).toBeInTheDocument();
    });

    it('shows a detail page\'s back link in the bar', () => {
      stubPhone(true);
      renderPage(
        <AdminPage title="Ana Quispe" back={{ to: '/admin/people', label: 'Volver a personas' }} />,
        '/admin/people/p-1',
      );

      expect(within(bar()).getByRole('link', { name: 'Volver a personas' })).toHaveAttribute('href', '/admin/people');
      expect(within(bar()).getByRole('heading', { level: 1, name: 'Ana Quispe' })).toBeInTheDocument();
    });

    // jsdom applies no CSS: the frame's own title and menu button give way in the stylesheet.
    it('gives the frame\'s title way to the page\'s, and the menu button to a back link', () => {
      const css = readFileSync('src/pages/Admin/css/admin-frame.css', 'utf8');
      const phone = css.slice(css.indexOf('@media (max-width: 899.98px)'));

      expect(phone).toMatch(/\.admin-frame__bar:has\(\.admin-bar\) \.admin-frame__title\s*{[^}]*display: none/);
      expect(phone).toMatch(/\.admin-frame__bar:has\(\.admin-bar__back\) \.admin-frame__opener\s*{[^}]*display: none/);
    });
  });

  // jsdom applies no CSS, so the rules that live only in the stylesheet are read from it.
  describe('the stylesheet', () => {
    const css = readFileSync('src/pages/Admin/css/admin-frame.css', 'utf8');

    it('puts the menu beside the page from 900px up and in a drawer below', () => {
      expect(css).toMatch(/@media \(min-width: 900px\)/);
      expect(css).toMatch(/\.admin-frame__side\s*{[^}]*position: fixed/);
      expect(css).toMatch(/\.admin-frame__side\s*{[^}]*translateX\(-100%\)/);
    });

    it('keeps the controls at least 4.4rem tall', () => {
      expect(css).toMatch(/\.admin-frame__link\s*{[^}]*min-height: 4\.4rem/);
      expect(css).toMatch(/\.admin-frame__opener[^{]*{[^}]*min-height: 4\.4rem/);
    });

    it('keeps the phone top bar at its own height however short the page is', () => {
      const base = css.match(/\.admin-frame\s*{([^}]*)}/)[1];
      expect(base).toMatch(/grid-template-rows:\s*auto 1fr/);
    });

    it('makes every button of the admin layout, panels included, 4.4rem tall below 900px', () => {
      const phone = css.match(/@media \(max-width: 899px\)\s*{([\s\S]*?)\n}/)[1];
      expect(phone).toMatch(/\.admin-frame button,\s*\.admin-frame \.button\s*{[^}]*min-height: 4\.4rem/);
    });

    it('does not stretch the sidebar over the title bar', () => {
      const wide = css.slice(css.indexOf('@media (min-width: 900px)'));
      expect(wide).toMatch(/\.admin-frame__side\s*{[^}]*bottom: auto/);
      expect(wide).toMatch(/\.admin-frame__side\s*{[^}]*max-height: 100dvh/);
      expect(wide).not.toMatch(/\.admin-frame__side\s*{[^}]*[^-]height: 100dvh/);
      expect(wide).toMatch(/\.admin-frame__side-head,[^{]*{[^}]*display: none/);
    });

    it('makes the open drawer focusable at once, with no visibility transition', () => {
      const open = css.match(/\.admin-frame--open \.admin-frame__side\s*{([^}]*)}/)[1];
      expect(open).toMatch(/visibility: visible/);
      expect(open).not.toMatch(/transition:[^;]*visibility/);
      // Closed, it hides after the slide out; a duration on visibility would delay the opening.
      expect(css).toMatch(/\.admin-frame__side\s*{[^}]*transition:[^;]*visibility 0s linear/);
    });

    it('lets the page shrink so nothing scrolls sideways', () => {
      expect(css).toMatch(/\.admin-frame__main\s*{[^}]*min-width: 0/);
    });

    it('draws the menu column, background and border, down to the bottom of the viewport', () => {
      const wide = css.slice(css.indexOf('@media (min-width: 900px)'));
      // The frame is at least the viewport tall, and the column spans both of its rows.
      expect(css).toMatch(/\.admin-frame\s*{[^}]*min-height: 100dvh/);
      const column = wide.match(/\.admin-frame::before\s*{([^}]*)}/)[1];
      expect(column).toMatch(/grid-column: 1;/);
      expect(column).toMatch(/grid-row: 1 \/ -1/);
      expect(column).toMatch(/background: var\(--surface-raised\)/);
      expect(column).toMatch(/border-inline-end: 1px solid var\(--surface-border-strong\)/);
      // The column takes the first cell, so the bar is placed there by hand.
      expect(wide).toMatch(/\.admin-frame__bar\s*{[^}]*grid-column: 1;[^}]*grid-row: 1;/);
    });

    it('keeps the drawer\'s close control one 4.4rem square that never wraps', () => {
      const closer = css.match(/\.admin-frame__closer\s*{([^}]*)}/)[1];
      expect(closer).toMatch(/min-width: 4\.4rem/);
      expect(closer).toMatch(/min-height: 4\.4rem/);
      expect(closer).toMatch(/flex-shrink: 0/);
    });
  });

  it('draws the drawer\'s close control as an icon, named "Cerrar el menú"', () => {
    renderFrame();

    const closer = screen.getByRole('button', { name: 'Cerrar el menú' });
    // No text to wrap beside the brand line: the name is the label, the icon is decoration.
    expect(closer).toHaveTextContent(/^$/);
    expect(closer.querySelector('.icon-x')).toHaveAttribute('aria-hidden', 'true');
  });

  describe('the keep-alive notice', () => {
    const TEN_DAYS = 10 * 24 * 60 * 60 * 1000;
    const staleInstant = () => new Date(Date.now() - TEN_DAYS).toISOString();

    // Services whose heartbeat read answers with `data`: an instant, or null when
    // no ping is recorded.
    const withLastPing = (data) => ({
      membership: { getLastPing: vi.fn(async () => ({ ok: true, data })) },
    });

    // The threshold comes from a build-time variable that a local env file may set.
    beforeEach(() => {
      vi.stubEnv('VITE_KEEPALIVE_ALERT_DAYS', '');
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('opens the main landmark and sits right before the page', async () => {
      renderFrame('/admin/people', withLastPing(staleInstant()));

      const notice = await screen.findByRole('status');
      const page = screen.getByRole('heading', { level: 2, name: 'members page' });
      const parts = Array.from(screen.getByRole('main').children);

      expect(notice).toHaveTextContent('El último ping de mantenimiento registrado fue el');
      expect(parts.indexOf(notice)).toBe(0);
      expect(parts.indexOf(page)).toBe(1);
      expect(screen.getByRole('main')).not.toContainElement(subNavigation());
    });

    it('stays while the administrator moves between admin pages, and reads only once', async () => {
      const services = withLastPing(staleInstant());
      renderFrame('/admin/people', services);
      await screen.findByRole('status');

      fireEvent.click(screen.getByRole('link', { name: 'open a member' }));

      expect(screen.getByRole('heading', { level: 2, name: 'member page' })).toBeInTheDocument();
      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(services.membership.getLastPing).toHaveBeenCalledTimes(1);
    });

    it('says nothing when no ping is recorded', async () => {
      const services = withLastPing(null);
      renderFrame('/admin/people', services);

      await waitFor(() => expect(services.membership.getLastPing).toHaveBeenCalledTimes(1));
      await act(async () => {});

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('leaves the frame as it was when there is nothing to say', () => {
      renderFrame('/admin/people', { auth: {} });

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: 'members page' })).toBeInTheDocument();
    });
  });
});
