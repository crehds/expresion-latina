import {
  render, screen, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { ContentTestProvider, withContent } from '../../features/catalog/composition/contentTestUtils';
import SessionContext from '../../features/accounts/composition/SessionProvider';
import Schedules from './Schedules';

// Session cards link to a teacher's profile, so the page needs a router even
// though nothing in these tests navigates.
const renderSchedules = () => render(<Schedules />, { wrapper: withContent(MemoryRouter) });

// jsdom implements no matchMedia at all, so the page would throw on construction.
// This also lets each test pick the viewport it is about.
function mockViewport(isWide) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: isWide,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
}

// A Tuesday, so "today" is a day the academy teaches.
const TUESDAY = new Date('2025-10-07T12:00:00');

beforeEach(() => {
  // Only the clock is faked. Faking timers as well would hang userEvent,
  // which waits on real ones.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TUESDAY);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Schedules on a narrow screen', () => {
  beforeEach(() => mockViewport(false));

  // Owner, L33: "mostrá los 7 días con "Sin clases este día"".
  it('offers the seven days of the week, and an empty day says so', async () => {
    const user = userEvent.setup();
    renderSchedules();

    ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].forEach((day) => {
      expect(screen.getByRole('button', { name: new RegExp(`^${day}`) })).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /^Domingo/ }));
    expect(screen.getByText('Sin clases este día.')).toBeInTheDocument();
  });

  it('starts on today', () => {
    renderSchedules();

    expect(screen.getByRole('button', { name: /^Martes/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Lunes/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('starts on the first day with classes when today has none', () => {
    vi.setSystemTime(new Date('2025-10-12T12:00:00'));
    renderSchedules();

    expect(screen.getByRole('button', { name: /^Lunes/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it("shows today's classes, earliest first", () => {
    renderSchedules();

    const times = screen.getAllByRole('article').map((card) => card.textContent);

    expect(times).toHaveLength(3);
    expect(times[0]).toContain('Sexy Style');
    expect(times[2]).toContain('Bachata');
  });

  it('swaps the list when another day is chosen', async () => {
    const user = userEvent.setup();
    renderSchedules();

    await user.click(screen.getByRole('button', { name: /^Viernes/ }));

    expect(screen.getByRole('button', { name: /^Viernes/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Reggaeton')).toBeInTheDocument();
    expect(screen.queryByText('Sexy Style')).not.toBeInTheDocument();
  });

  it('shows one day at a time, not the whole week', () => {
    renderSchedules();

    expect(screen.queryByText('Reggaeton')).not.toBeInTheDocument();
  });
});

describe('Schedules on a wide screen', () => {
  beforeEach(() => mockViewport(true));

  it('shows every teaching day as its own column', () => {
    renderSchedules();

    ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'].forEach((day) => {
      expect(screen.getByRole('heading', { name: new RegExp(`^${day}`) })).toBeInTheDocument();
    });
  });

  it('shows the whole week at once', () => {
    renderSchedules();

    expect(screen.getByText('Reggaeton')).toBeInTheDocument();
    expect(screen.getAllByText('Bachata')).toHaveLength(2);
  });

  // Owner, L32: the notice goes "arriba del calendario".
  it('puts the sign-up notice above the week', () => {
    const SignedOut = withContent(({ children }) => (
      <MemoryRouter>
        <SessionContext.Provider value={{ status: 'signed-out' }}>{children}</SessionContext.Provider>
      </MemoryRouter>
    ));
    render(<Schedules />, { wrapper: SignedOut });

    const notice = screen.getByRole('complementary', { name: '¿Quieres inscribirte?' });
    const monday = screen.getByRole('region', { name: 'Lunes' });
    // eslint-disable-next-line no-bitwise
    expect(notice.compareDocumentPosition(monday) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows a column for each of the seven days, an empty one saying so', () => {
    renderSchedules();

    expect(screen.getAllByRole('region')).toHaveLength(7);
    expect(screen.getByRole('region', { name: 'Domingo' })).toHaveTextContent('Sin clases este día.');
  });

  it('offers no day picker', () => {
    renderSchedules();

    expect(screen.queryByRole('group', { name: 'Elegir día' })).not.toBeInTheDocument();
  });

  // The flyer's two ninety-minute Monday classes and its lone Friday morning
  // class are exactly what a shared-row grid could not hold.
  it('keeps each day independent of the others', () => {
    renderSchedules();

    const friday = screen.getByRole('region', { name: 'Viernes' });

    expect(friday).toHaveTextContent('10:00');
    expect(friday).toHaveTextContent('Heels');
  });
});

// Shows where the router is, so a test can say what the address is after a click
// without reaching into the router itself.
function LocationProbe() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{`${pathname}${search}`}</output>;
}

const renderAt = (...entries) => render(
  <MemoryRouter initialEntries={entries}>
    <ContentTestProvider>
      <Schedules />
      <LocationProbe />
    </ContentTestProvider>
  </MemoryRouter>,
);

// The first teacher link of the cards on screen: its text is the teacher's name and
// its href carries the id, so the test needs to know nothing about the data.
const firstTeacherLink = () => within(screen.getAllByRole('article')[0]).getByRole('link');

describe('Schedules linking a teacher', () => {
  beforeEach(() => mockViewport(false));

  it('points the teacher of each card at the teacher page', () => {
    renderAt('/schedules');

    expect(firstTeacherLink().getAttribute('href')).toMatch(/^\/teachers\/[\w-]+$/);
  });

  it('keeps the day when the visitor comes back from a teacher', async () => {
    const user = userEvent.setup();
    renderAt('/schedules');
    await user.click(screen.getByRole('button', { name: /^Viernes/ }));

    expect(screen.getByRole('button', { name: /^Viernes/ })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Schedules on a wide screen, linking a teacher', () => {
  beforeEach(() => mockViewport(true));

  it('keeps the week on screen', () => {
    renderAt('/schedules');

    expect(firstTeacherLink().getAttribute('href')).toMatch(/^\/teachers\//);
    expect(screen.getByRole('region', { name: 'Viernes' })).toBeInTheDocument();
  });
});
