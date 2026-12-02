import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';

import App from './App';
import { ContentTestProvider } from './features/catalog/composition/contentTestUtils';
import SessionContext from './features/accounts/composition/SessionProvider';
import { CURRENT_NOTICE_VERSION } from './features/accounts/domain/noticeVersion';
import BackendContext, { BackendProvider } from './shared/backend/BackendContext';

// The genres page stays pending until a test lets its chunk through.
const genresChunk = vi.hoisted(() => ({ release: () => {}, gate: null }));
vi.mock('./pages/Admin/AdminGenres', async () => {
  await genresChunk.gate;
  return { default: () => <h2>genres page</h2> };
});

// Every page is behind React.lazy, so rendering is not finished until the
// route's chunk has resolved. Waiting here keeps that resolution inside the
// test rather than letting it land after the assertions.
async function renderAt(path) {
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <ContentTestProvider><App /></ContentTestProvider>
    </MemoryRouter>,
  );

  // Well above the 1s default: jest transforms every image and video the data
  // layer registers before this chunk resolves, which takes about 1.2s here.
  await screen.findByRole('heading', { name: /Mapa/ }, { timeout: 5000 });

  return result;
}

// The logo link is the public header's; no role tells the footer from a page's.
const publicHeader = () => screen.queryByRole('link', { name: 'Expresión Latina, inicio' });
const publicFooter = () => document.querySelector('footer.footer');

// Everything else here uses MemoryRouter, which cannot catch a wrong base
// path. This renders the production configuration: a real BrowserRouter
// reading PUBLIC_URL, which is what a blank deployed page comes down to.
describe('App mounted the way it is deployed', () => {
  it('matches a route at the site root', async () => {
    render(
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <ContentTestProvider><App /></ContentTestProvider>
      </BrowserRouter>,
    );

    // findAll, not find: the carousel wraps around, so it clones its slides.
    const posters = await screen.findAllByRole('img', { name: 'Casting de la academia' });

    expect(posters.length).toBeGreaterThan(0);
  });
});

describe('App', () => {
  it('renders every navigation entry', async () => {
    await renderAt('/contact');

    [
      'Inicio',
      'Profesores',
      'Clases',
      'Horario',
      'Encuéntranos',
    ].forEach((label) => {
      expect(screen.getByText(label)).toBeInTheDocument();
    });

    // Opinions are a section of the landing page, not somewhere to navigate
    // to, so the menu must not offer them.
    expect(screen.queryByText('Reseñas')).not.toBeInTheDocument();
  });

  it('shows the public header and footer on a public route', async () => {
    await renderAt('/contact');

    expect(publicHeader()).toBeInTheDocument();
    expect(publicFooter()).toBeInTheDocument();
  });

  it('marks the entry for the current route as active', async () => {
    await renderAt('/contact');

    expect(screen.getByText('Encuéntranos')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Inicio')).not.toHaveAttribute('aria-current');
  });

  // Proves the Suspense boundary and the route's chunk resolve rather than
  // leaving the loader on screen forever.
  it('resolves the lazy chunk for a route', async () => {
    await renderAt('/contact');

    expect(screen.getByRole('heading', { name: /Info/ })).toBeInTheDocument();
  });
});

describe('App with the backend disabled', () => {
  // The kill switch reads the environment when the provider mounts, and a local
  // env file or a shell can hold both variables, so this case blanks them
  // itself instead of trusting the machine it runs on.
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // The default build: no env vars, so no kill switch to flip and nothing to create.
  it('renders the public routes as before and creates no services', async () => {
    const createServices = vi.fn();
    render(
      <MemoryRouter initialEntries={['/contact']}>
        <BackendProvider createServices={createServices}>
          <ContentTestProvider><App /></ContentTestProvider>
        </BackendProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Mapa/ }, { timeout: 5000 }))
      .toBeInTheDocument();
    expect(screen.getByText('Encuéntranos')).toHaveAttribute('aria-current', 'page');
    expect(createServices).not.toHaveBeenCalled();
  });
});

describe('App with a pending consent', () => {
  const pendingSession = {
    status: 'signed-in',
    session: { userId: 'user-1', email: 'ana@example.test' },
    profile: {
      id: 'user-1', fullName: '', consentVersion: null, consentAt: null, isAdmin: false,
    },
    errorCode: null,
    start: vi.fn(),
    refresh: vi.fn(),
    signOut: vi.fn(),
  };

  function renderPending(path) {
    window.sessionStorage.clear();
    return render(
      <MemoryRouter initialEntries={[path]}>
        <BackendContext.Provider value={{ enabled: true, services: { auth: {} } }}>
          <SessionContext.Provider value={pendingSession}>
            <ContentTestProvider><App /></ContentTestProvider>
          </SessionContext.Provider>
        </BackendContext.Provider>
      </MemoryRouter>,
    );
  }

  it('replaces the page with the consent screen and keeps the header', async () => {
    renderPending('/contact');

    expect(await screen.findByRole('heading', { level: 1, name: 'Necesitamos tu consentimiento' }))
      .toBeInTheDocument();
    expect(screen.getByText('Inicio')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Mapa/ })).not.toBeInTheDocument();
  });

  it('lets the member read the privacy notice instead of the consent screen', async () => {
    renderPending('/privacy');

    expect(await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidad' }, { timeout: 5000 }))
      .toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Necesitamos tu consentimiento' }))
      .not.toBeInTheDocument();
  });
});

describe('App account routes', () => {
  const ROUTES = [
    '/login',
    '/auth/callback',
    '/auth/confirm',
    '/privacy',
    '/account',
    '/admin/members',
    '/admin/members/00000000-0000-4000-8000-000000000000',
    '/admin/attendance',
  ];

  it.each(ROUTES)('renders the not-found page at %s while the backend is off', async (path) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <ContentTestProvider><App /></ContentTestProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: /no encontramos/i }, { timeout: 5000 }))
      .toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Ingresar' })).not.toBeInTheDocument();
  });

  describe('while the backend is on', () => {
    const signedOut = {
      status: 'signed-out',
      session: null,
      profile: null,
      errorCode: null,
      start: vi.fn(async () => {}),
      refresh: vi.fn(async () => {}),
      signOut: vi.fn(async () => {}),
    };
    const auth = { getProviders: vi.fn(async () => ({ ok: true, data: { google: false } })) };

    function renderOn(path) {
      return render(
        <MemoryRouter initialEntries={[path]}>
          <BackendContext.Provider value={{ enabled: true, services: { auth } }}>
            <SessionContext.Provider value={signedOut}>
              <ContentTestProvider><App /></ContentTestProvider>
            </SessionContext.Provider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );
    }

    it('renders the login page at /login', async () => {
      renderOn('/login');

      expect(await screen.findByRole('heading', { level: 1, name: 'Ingresar' }, { timeout: 5000 }))
        .toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
    });

    it('renders the auth callback page at /auth/callback', async () => {
      renderOn('/auth/callback');

      expect(await screen.findByRole('link', { name: 'Ir a ingresar' }, { timeout: 5000 }))
        .toHaveAttribute('href', '/login');
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
    });

    it('renders the email link page at /auth/confirm, and verifies nothing on its own', async () => {
      const verifyEmailLink = vi.fn();
      const services = { auth: { verifyEmailLink } };
      render(
        <MemoryRouter initialEntries={['/auth/confirm?token_hash=hash-1&type=recovery']}>
          <BackendContext.Provider value={{ enabled: true, services }}>
            <SessionContext.Provider value={signedOut}>
              <ContentTestProvider><App /></ContentTestProvider>
            </SessionContext.Provider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );

      expect(await screen.findByRole('button', { name: 'Continuar' }, { timeout: 5000 }))
        .toBeInTheDocument();
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
      expect(verifyEmailLink).not.toHaveBeenCalled();
    });

    it('renders the privacy notice at /privacy', async () => {
      renderOn('/privacy');

      expect(await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidad' }, { timeout: 5000 }))
        .toBeInTheDocument();
      expect(screen.getByText(/^Versión \d{4}-\d{2}-\d{2}$/)).toBeInTheDocument();
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
    });

    it('renders the account page at /account for a signed-in member', async () => {
      const signedIn = {
        ...signedOut,
        status: 'signed-in',
        session: { userId: 'user-1', email: 'ana@example.test' },
        profile: {
          id: 'user-1',
          fullName: 'Ana Perez',
          consentVersion: CURRENT_NOTICE_VERSION,
          consentAt: '2026-10-01T10:00:00+00:00',
          isAdmin: false,
        },
      };
      render(
        <MemoryRouter initialEntries={['/account']}>
          <BackendContext.Provider value={{ enabled: true, services: { auth } }}>
            <SessionContext.Provider value={signedIn}>
              <ContentTestProvider><App /></ContentTestProvider>
            </SessionContext.Provider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );

      expect(await screen.findByRole('heading', { level: 1, name: 'Mi cuenta' }, { timeout: 5000 }))
        .toBeInTheDocument();
      expect(screen.getByText('ana@example.test')).toBeInTheDocument();
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
    });

    it('sends a visitor from /account to the login page', async () => {
      renderOn('/account');

      expect(await screen.findByRole('heading', { level: 1, name: 'Ingresar' }, { timeout: 5000 }))
        .toBeInTheDocument();
    });

    it('asks the backend for nothing and starts no session at /privacy', async () => {
      const session = {
        ...signedOut,
        start: vi.fn(async () => {}),
        refresh: vi.fn(async () => {}),
      };
      const services = {
        auth: { getProviders: vi.fn(async () => ({ ok: true, data: { google: false } })) },
      };
      render(
        <MemoryRouter initialEntries={['/privacy']}>
          <BackendContext.Provider value={{ enabled: true, services }}>
            <SessionContext.Provider value={session}>
              <ContentTestProvider><App /></ContentTestProvider>
            </SessionContext.Provider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );

      await screen.findByRole('heading', { level: 1, name: 'Aviso de privacidad' }, { timeout: 5000 });

      expect(session.start).not.toHaveBeenCalled();
      expect(session.refresh).not.toHaveBeenCalled();
      expect(services.auth.getProviders).not.toHaveBeenCalled();
    });

    it('still renders the public routes', async () => {
      renderOn('/contact');

      expect(await screen.findByRole('heading', { name: /Mapa/ }, { timeout: 5000 })).toBeInTheDocument();
    });
  });
});

describe('App admin routes', () => {
  const profile = (isAdmin) => ({
    id: 'user-1',
    fullName: 'Ana Perez',
    consentVersion: CURRENT_NOTICE_VERSION,
    consentAt: '2026-10-01T10:00:00+00:00',
    isAdmin,
  });
  const sessionOf = (overrides) => ({
    status: 'signed-in',
    session: { userId: 'user-1', email: 'ana@example.test' },
    profile: profile(true),
    errorCode: null,
    start: vi.fn(async () => {}),
    refresh: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...overrides,
  });
  const SIGNED_OUT = { status: 'signed-out', session: null, profile: null };

  const MEMBER_ID = '3b241101-e2bb-4255-8caf-4136c566a962';
  const member = {
    id: MEMBER_ID,
    fullName: 'Beto Ruiz',
    email: 'beto@example.test',
    paidUntil: '2026-10-31',
    isActive: true,
  };

  function renderAdmin(path, session, { useTransitions } = {}) {
    const searchMembers = vi.fn(async () => ({ ok: true, data: [member] }));
    const getMember = vi.fn(async () => ({ ok: true, data: member }));
    const listPeriods = vi.fn(async () => ({ ok: true, data: [] }));
    const listUpcomingConfirmations = vi.fn(async () => ({ ok: true, data: [] }));
    const services = {
      auth: { getProviders: vi.fn(async () => ({ ok: true, data: { google: false } })) },
      membership: { searchMembers, getMember, listPeriods },
      attendance: { listUpcomingConfirmations },
      rentalsAdmin: { listRenters: vi.fn(async () => ({ ok: true, data: [] })) },
      peopleAdmin: { search: vi.fn(async () => ({ ok: true, data: [] })) },
      subscriptionsAdmin: {
        list: vi.fn(async () => ({ ok: true, data: [] })),
        listDetails: vi.fn(async () => ({ ok: true, data: [] })),
        listPackages: vi.fn(async () => ({ ok: true, data: [] })),
      },
    };
    render(
      <MemoryRouter initialEntries={[path]} useTransitions={useTransitions}>
        <BackendContext.Provider value={{ enabled: true, services }}>
          <SessionContext.Provider value={session}>
            <ContentTestProvider><App /></ContentTestProvider>
          </SessionContext.Provider>
        </BackendContext.Provider>
      </MemoryRouter>,
    );
    return {
      searchMembers, getMember, listPeriods, listUpcomingConfirmations, session,
    };
  }

  const heading = (level, name) => screen.findByRole('heading', { level, name }, { timeout: 5000 });

  it('sends a visitor from the members page to the login page, asking the backend for nothing', async () => {
    const { searchMembers, session } = renderAdmin('/admin/members', sessionOf(SIGNED_OUT));

    expect(await heading(1, 'Ingresar')).toBeInTheDocument();
    expect(session.start).toHaveBeenCalled();
    expect(searchMembers).not.toHaveBeenCalled();
  });

  it('renders the not-found page for a member who is not an administrator, asking the backend for nothing', async () => {
    const { searchMembers } = renderAdmin('/admin/members', sessionOf({ profile: profile(false) }));

    expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
    // What the guard turns away still sits in the public layout.
    expect(publicHeader()).toBeInTheDocument();
    expect(publicFooter()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Miembros' })).not.toBeInTheDocument();
    expect(searchMembers).not.toHaveBeenCalled();
  });

  it('sends a visitor from the page of a member to the login page, asking the backend for nothing', async () => {
    const { getMember, listPeriods, session } = renderAdmin(
      `/admin/members/${MEMBER_ID}`,
      sessionOf(SIGNED_OUT),
    );

    expect(await heading(1, 'Ingresar')).toBeInTheDocument();
    expect(session.start).toHaveBeenCalled();
    expect(getMember).not.toHaveBeenCalled();
    expect(listPeriods).not.toHaveBeenCalled();
  });

  it('renders the not-found page at the page of a member for someone who is not an administrator, asking the backend for nothing', async () => {
    const { getMember, listPeriods } = renderAdmin(
      `/admin/members/${MEMBER_ID}`,
      sessionOf({ profile: profile(false) }),
    );

    expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Beto Ruiz' })).not.toBeInTheDocument();
    expect(getMember).not.toHaveBeenCalled();
    expect(listPeriods).not.toHaveBeenCalled();
  });

  it('answers not found at the page of a member while the backend is off, even for an administrator session', async () => {
    render(
      <MemoryRouter initialEntries={[`/admin/members/${MEMBER_ID}`]}>
        <SessionContext.Provider value={sessionOf()}>
          <ContentTestProvider><App /></ContentTestProvider>
        </SessionContext.Provider>
      </MemoryRouter>,
    );

    expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
  });

  it('answers not found while the backend is off, even if a session says the member is an administrator', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/members']}>
        <SessionContext.Provider value={sessionOf()}>
          <ContentTestProvider><App /></ContentTestProvider>
        </SessionContext.Provider>
      </MemoryRouter>,
    );

    expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
  });

  it('sends a visitor from the attendance page to the login page, asking the backend for nothing', async () => {
    const { listUpcomingConfirmations, session } = renderAdmin(
      '/admin/attendance',
      sessionOf(SIGNED_OUT),
    );

    expect(await heading(1, 'Ingresar')).toBeInTheDocument();
    expect(session.start).toHaveBeenCalled();
    expect(listUpcomingConfirmations).not.toHaveBeenCalled();
  });

  it('renders the not-found page at the attendance page for someone who is not an administrator, asking the backend for nothing', async () => {
    const { listUpcomingConfirmations } = renderAdmin(
      '/admin/attendance',
      sessionOf({ profile: profile(false) }),
    );

    expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Asistencia' })).not.toBeInTheDocument();
    expect(listUpcomingConfirmations).not.toHaveBeenCalled();
  });

  it('answers not found at the attendance page while the backend is off, even for an administrator session', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/attendance']}>
        <SessionContext.Provider value={sessionOf()}>
          <ContentTestProvider><App /></ContentTestProvider>
        </SessionContext.Provider>
      </MemoryRouter>,
    );

    expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
  });

  describe('for an administrator', () => {
    it('renders the attendance page inside the admin frame, with its entries marked', async () => {
      const { listUpcomingConfirmations, searchMembers } = renderAdmin(
        '/admin/attendance',
        sessionOf(),
      );

      expect(await heading(1, 'Administración')).toBeInTheDocument();
      expect(await heading(2, 'Asistencia')).toBeInTheDocument();
      // The week overview (delivery 4) reads the pase libre confirmations once.
      await waitFor(() => expect(listUpcomingConfirmations).toHaveBeenCalledTimes(1));
      expect(searchMembers).not.toHaveBeenCalled();
      const subNavigation = screen.getByRole('navigation', { name: 'Secciones de administración' });
      expect(within(subNavigation).getByRole('link', { name: 'Asistencia' }))
        .toHaveAttribute('aria-current', 'page');
      expect(within(subNavigation).getByRole('link', { name: 'Personas' }))
        .not.toHaveAttribute('aria-current');
      // The admin layout has no public menu: its own menu is the one that marks the page.
      expect(screen.queryByText('Admin')).not.toBeInTheDocument();
    });

    it('renders the admin layout without the public header and footer', async () => {
      renderAdmin('/admin/members', sessionOf());

      await heading(1, 'Administración');

      expect(publicHeader()).not.toBeInTheDocument();
      expect(publicFooter()).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Volver al sitio' })).toHaveAttribute('href', '/');
    });

    it('brings the public header and footer back when the administrator leaves for the site', async () => {
      renderAdmin('/admin/members', sessionOf());
      await heading(1, 'Administración');

      fireEvent.click(screen.getByRole('link', { name: 'Volver al sitio' }));

      expect(await screen.findByRole('link', { name: 'Expresión Latina, inicio' })).toBeInTheDocument();
      expect(publicFooter()).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Secciones de administración' })).not.toBeInTheDocument();
    });

    it('keeps the admin menu, and not the public header, while a lazy admin page loads', async () => {
      genresChunk.gate = new Promise((resolve) => { genresChunk.release = resolve; });
      // The router wraps navigations in a transition, which keeps the old page; turned off
      // here, the boundary suspends again and the frame's layout effects are cleaned up.
      renderAdmin('/admin/members', sessionOf(), { useTransitions: false });
      await heading(1, 'Administración');

      fireEvent.click(screen.getByRole('link', { name: 'Géneros' }));

      // The chunk has not arrived: the frame must not hand the page back to the public layout.
      expect(screen.getByRole('navigation', { name: 'Secciones de administración' })).toBeInTheDocument();
      expect(publicHeader()).not.toBeInTheDocument();
      expect(publicFooter()).not.toBeInTheDocument();
      genresChunk.release();
      expect(await heading(2, 'genres page')).toBeInTheDocument();
      expect(publicHeader()).not.toBeInTheDocument();
    });

    it('renders the renters page inside the admin frame, with its entry marked', async () => {
      renderAdmin('/admin/renters', sessionOf());

      expect(await heading(2, 'Arrendatarios')).toBeInTheDocument();
      const subNavigation = screen.getByRole('navigation', { name: 'Secciones de administración' });
      expect(within(subNavigation).getByRole('link', { name: 'Arrendatarios' }))
        .toHaveAttribute('aria-current', 'page');
      expect(within(subNavigation).getByRole('link', { name: 'Calendario' }))
        .toHaveAttribute('href', '/admin/rentals');
    });

    it.each([
      ['/admin/rentals', 'Calendario'],
      ['/admin/rentals/list', 'Lista'],
      ['/admin/rentals/rates', 'Tarifas'],
    ])('answers %s inside the admin frame, with its entry marked', async (path, entry) => {
      renderAdmin(path, sessionOf());

      expect(await heading(1, 'Administración')).toBeInTheDocument();
      const subNavigation = screen.getByRole('navigation', { name: 'Secciones de administración' });
      expect(within(subNavigation).getByRole('link', { name: entry }))
        .toHaveAttribute('aria-current', 'page');
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
    });

    it('moves from the members page to the attendance page through the sub-navigation', async () => {
      const { listUpcomingConfirmations } = renderAdmin('/admin/members', sessionOf());
      await heading(1, 'Administración');

      fireEvent.click(within(screen.getByRole('navigation', { name: 'Secciones de administración' }))
        .getByRole('link', { name: 'Asistencia' }));

      expect(await heading(2, 'Asistencia')).toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(listUpcomingConfirmations).toHaveBeenCalledTimes(1);
    });

    it('renders the members page inside the admin frame', async () => {
      const { searchMembers } = renderAdmin('/admin/members', sessionOf());

      expect(await heading(1, 'Administración')).toBeInTheDocument();
      expect(await heading(2, 'Miembros')).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: 'Beto Ruiz' }))
        .toHaveAttribute('href', `/admin/members/${MEMBER_ID}`);
      expect(searchMembers).toHaveBeenCalledWith('');
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
    });

    // A link in the directory used to lead to the catch-all not-found page, because no
    // route answered to the address of a member.
    it('follows a member link from the directory to the page of that member, inside the same admin frame', async () => {
      const { getMember, listPeriods } = renderAdmin('/admin/members', sessionOf());
      await heading(1, 'Administración');

      fireEvent.click(await screen.findByRole('link', { name: 'Beto Ruiz' }));

      expect(await heading(2, 'Beto Ruiz')).toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(screen.getByRole('heading', { level: 1, name: 'Administración' })).toBeInTheDocument();
      expect(screen.getAllByRole('main')).toHaveLength(1);
      expect(screen.queryByRole('heading', { level: 2, name: 'Miembros' })).not.toBeInTheDocument();
      expect(await heading(3, 'Pagos registrados')).toBeInTheDocument();
      expect(getMember).toHaveBeenCalledWith(MEMBER_ID);
      expect(listPeriods).toHaveBeenCalledWith(MEMBER_ID);
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
    });

    it('renders the page of a member at its address, off the sub-navigation since Personas replaced it', async () => {
      const { getMember } = renderAdmin(`/admin/members/${MEMBER_ID}`, sessionOf());

      expect(await heading(2, 'Beto Ruiz')).toBeInTheDocument();
      expect(screen.getByText('beto@example.test')).toBeInTheDocument();
      expect(screen.getByText('Activo')).toBeInTheDocument();
      expect(screen.getByText('Pagado hasta 31 de octubre de 2026')).toBeInTheDocument();
      const subNavigation = screen.getByRole('navigation', { name: 'Secciones de administración' });
      expect(within(subNavigation).queryByRole('link', { name: 'Miembros' })).not.toBeInTheDocument();
      expect(within(subNavigation).queryByRole('link', { current: 'page' })).not.toBeInTheDocument();
      expect(screen.queryByText('Admin')).not.toBeInTheDocument();
      expect(getMember).toHaveBeenCalledTimes(1);
    });

    it('goes back from the page of a member to the directory, which lists the members again', async () => {
      const { searchMembers } = renderAdmin(`/admin/members/${MEMBER_ID}`, sessionOf());
      await heading(2, 'Beto Ruiz');

      fireEvent.click(screen.getByRole('link', { name: 'Volver a miembros' }));

      expect(await heading(2, 'Miembros')).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: 'Beto Ruiz' })).toBeInTheDocument();
      expect(searchMembers).toHaveBeenCalledWith('');
    });

    it('says inside the frame that the member is not there for an address that holds no id, asking for nothing', async () => {
      const { getMember, listPeriods } = renderAdmin('/admin/members/not-a-uuid', sessionOf());

      expect(await heading(2, 'Miembro no encontrado')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Administración' })).toBeInTheDocument();
      expect(screen.getAllByRole('main')).toHaveLength(1);
      expect(screen.getByRole('link', { name: 'Volver a miembros' })).toBeInTheDocument();
      expect(getMember).not.toHaveBeenCalled();
      expect(listPeriods).not.toHaveBeenCalled();
    });

    it('does not turn a longer address into the page of a member', async () => {
      const { getMember } = renderAdmin(`/admin/members/${MEMBER_ID}/payments`, sessionOf());

      expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
      expect(getMember).not.toHaveBeenCalled();
    });

    it('keeps the members page reachable by its address, off the sub-navigation since Personas replaced it', async () => {
      renderAdmin('/admin/members', sessionOf());

      await heading(1, 'Administración');

      const subNavigation = screen.getByRole('navigation', { name: 'Secciones de administración' });
      expect(within(subNavigation).queryByRole('link', { name: 'Miembros' })).not.toBeInTheDocument();
      expect(within(subNavigation).getByRole('link', { name: 'Personas' }))
        .toHaveAttribute('href', '/admin/people');
      expect(screen.queryByText('Admin')).not.toBeInTheDocument();
      await screen.findByText('Beto Ruiz');
    });

    it.each([
      ['/admin/people', 'Personas'],
      ['/admin/subscriptions', 'Inscripciones'],
      ['/admin/packages', 'Paquetes'],
    ])('renders %s inside the admin frame with its entry marked', async (path, name) => {
      renderAdmin(path, sessionOf());

      expect(await heading(2, name)).toBeInTheDocument();
      const subNavigation = screen.getByRole('navigation', { name: 'Secciones de administración' });
      expect(within(subNavigation).getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
    });

    it('renders the file of a person inside the admin frame, with Personas marked', async () => {
      renderAdmin('/admin/people/00000000-0000-4000-8000-000000000001', sessionOf());

      expect(await heading(1, 'Administración')).toBeInTheDocument();
      expect(screen.queryByText(/no encontramos/i)).not.toBeInTheDocument();
      const subNavigation = screen.getByRole('navigation', { name: 'Secciones de administración' });
      expect(within(subNavigation).getByRole('link', { name: 'Personas' }))
        .toHaveAttribute('aria-current', 'page');
    });

    it('does not turn /admin on its own into an empty admin page', async () => {
      const { searchMembers } = renderAdmin('/admin', sessionOf());

      expect(await heading(1, /no encontramos/i)).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Administración' })).not.toBeInTheDocument();
      expect(searchMembers).not.toHaveBeenCalled();
    });
  });
});
