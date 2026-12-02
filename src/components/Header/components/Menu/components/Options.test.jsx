import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import BackendContext from '../../../../../shared/backend/BackendContext';
import { hasStoredSession } from '../../../../../shared/backend/client';
import SessionContext, { SessionProvider } from '../../../../../features/accounts/composition/SessionProvider';
import Options from './Options';

vi.mock('../../../../../shared/backend/client', async (importOriginal) => ({
  ...(await importOriginal()),
  hasStoredSession: vi.fn(() => false),
}));

// Every entry name ever rendered, even one replaced right away.
const rendered = vi.hoisted(() => []);
vi.mock('./Option', async (importOriginal) => {
  const { default: Real } = await importOriginal();
  return {
    default: ({
      activePath = undefined, location, name, onNavigate, path,
    }) => {
      rendered.push(name);
      return (
        <Real
          activePath={activePath}
          location={location}
          name={name}
          onNavigate={onNavigate}
          path={path}
        />
      );
    },
  };
});

const FIVE = ['Inicio', 'Profesores', 'Clases', 'Horario', 'Encuéntranos'];

const PROFILE = {
  id: 'user-1',
  fullName: 'Ana Perez',
  consentVersion: '2026-01-01',
  consentAt: '2026-10-01T10:00:00+00:00',
  isAdmin: false,
};

// `session` omitted renders with no provider at all, as the app does while the
// backend is off.
function renderOptions({ session = undefined, path = '/', services = undefined } = {}) {
  const options = <Options onNavigate={vi.fn()} />;
  const withSession = session
    ? <SessionContext.Provider value={session}>{options}</SessionContext.Provider>
    : options;
  const backend = { enabled: true, services };
  render(
    <MemoryRouter initialEntries={[path]}>
      {services
        ? <BackendContext.Provider value={backend}>{withSession}</BackendContext.Provider>
        : withSession}
    </MemoryRouter>,
  );
}

const labels = () => within(screen.getByRole('list'))
  .getAllByRole('link')
  .map((link) => link.textContent);

describe('Options', () => {
  it('lists exactly the five public entries with no session provider', () => {
    renderOptions();

    expect(labels()).toEqual(FIVE);
  });

  it.each(['disabled', 'loading'])('lists exactly the five public entries when the session is %s', (status) => {
    renderOptions({ session: { status, session: null, profile: null } });

    expect(labels()).toEqual(FIVE);
  });

  it.each(['idle', 'signed-out', 'error'])('adds "Ingresar" to /login when the session is %s', (status) => {
    renderOptions({ session: { status, session: null, profile: null } });

    expect(labels()).toEqual([...FIVE, 'Ingresar']);
    expect(screen.getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/login');
  });

  it('adds "Mi cuenta" to /account, and no "Ingresar", for a signed-in member', () => {
    renderOptions({ session: { status: 'signed-in', session: {}, profile: PROFILE } });

    expect(labels()).toEqual([...FIVE, 'Mi cuenta']);
    expect(screen.getByRole('link', { name: 'Mi cuenta' })).toHaveAttribute('href', '/account');
  });

  describe('"Mis clases"', () => {
    const signedIn = (profile = PROFILE) => ({
      status: 'signed-in', session: { userId: 'user-1' }, profile,
    });
    const teacherService = (data) => ({
      courseAttendance: { myTeacher: vi.fn(async () => ({ ok: true, data })) },
    });

    it('is offered to an account linked to a teacher, asking for that account', async () => {
      const services = teacherService({ teacherId: 't-1' });
      renderOptions({ session: signedIn(), services });

      expect(await screen.findByRole('link', { name: 'Mis clases' })).toHaveAttribute('href', '/my-classes');
      expect(labels()).toEqual([...FIVE, 'Mis clases', 'Mi cuenta']);
      expect(services.courseAttendance.myTeacher).toHaveBeenCalledWith('user-1');
    });

    it('is never offered to an admin, a member or a visitor who is not linked', async () => {
      const services = teacherService(null);
      renderOptions({ session: signedIn({ ...PROFILE, isAdmin: true }), services });

      await waitFor(() => expect(services.courseAttendance.myTeacher).toHaveBeenCalled());
      expect(labels()).toEqual([...FIVE, 'Admin', 'Mi cuenta']);
    });

    it('is not asked for while signed out', () => {
      const services = teacherService({ teacherId: 't-1' });
      renderOptions({ session: { status: 'signed-out', session: null, profile: null }, services });

      expect(services.courseAttendance.myTeacher).not.toHaveBeenCalled();
      expect(labels()).toEqual([...FIVE, 'Ingresar']);
    });
  });

  it('adds "Admin" to /admin/people for a signed-in admin', () => {
    renderOptions({
      session: { status: 'signed-in', session: {}, profile: { ...PROFILE, isAdmin: true } },
    });

    expect(labels()).toEqual([...FIVE, 'Admin', 'Mi cuenta']);
    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin/people');
  });

  it('marks the entry of the current route as active, the new ones included', () => {
    renderOptions({
      session: { status: 'signed-in', session: {}, profile: PROFILE },
      path: '/account',
    });

    expect(screen.getByRole('link', { name: 'Mi cuenta' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current');
  });

  it('lights "Admin" on a page under /admin/members', () => {
    renderOptions({
      session: { status: 'signed-in', session: {}, profile: { ...PROFILE, isAdmin: true } },
      path: '/admin/members/user-1',
    });

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
  });

  it('lights "Admin" on every admin page, not only the one it links to', () => {
    renderOptions({
      session: { status: 'signed-in', session: {}, profile: { ...PROFILE, isAdmin: true } },
      path: '/admin/attendance',
    });

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Mi cuenta' })).not.toHaveAttribute('aria-current');
  });

  describe('with the real session provider', () => {
    function renderWithProvider(stored) {
      hasStoredSession.mockReturnValue(stored);
      rendered.length = 0;
      const auth = { getSession: vi.fn(() => new Promise(() => {})) };
      render(
        <MemoryRouter>
          <BackendContext.Provider value={{ enabled: true, services: { auth } }}>
            <SessionProvider><Options onNavigate={vi.fn()} /></SessionProvider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );
      return rendered;
    }

    it('never shows "Ingresar" while a stored session loads', () => {
      expect(renderWithProvider(true)).not.toContain('Ingresar');
    });

    it('shows "Ingresar" when no session is stored', () => {
      expect(renderWithProvider(false)).toContain('Ingresar');
    });
  });
});
