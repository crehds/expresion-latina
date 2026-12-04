import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { ContentTestProvider } from '../../features/catalog/composition/contentTestUtils';
import Home from './Home';
import getPosters from './services/posters';

vi.mock('./services/posters', () => ({ default: vi.fn() }));

// A Tuesday, so the today strip has classes on it.
const TUESDAY = new Date('2025-10-07T12:00:00');

beforeEach(() => {
  // Only the clock is faked. Faking timers as well would hang userEvent.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TUESDAY);
  getPosters.mockReset();
  getPosters.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

// Shows where the router is, so a test can say what the address is after a click
// without reaching into the router itself.
function LocationProbe() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{`${pathname}${search}`}</output>;
}

const renderAt = (entry) => render(
  <MemoryRouter initialEntries={[entry]}>
    <ContentTestProvider>
      <Home />
      <LocationProbe />
    </ContentTestProvider>
  </MemoryRouter>,
);

const currentAddress = () => screen.getByTestId('location').textContent;

const strip = () => screen.getByRole('region', { name: 'Hoy, martes' });
const firstTeacherLink = () => within(within(strip()).getAllByRole('article')[0]).getByRole('link');

describe('Home linking a teacher to the teacher page', () => {
  it('links the teacher of a strip class to the teacher page', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(firstTeacherLink());

    expect(currentAddress()).toMatch(/^\/teachers\/[\w-]+$/);
  });

  it('sends a link shared before the profile became a page to the teacher page', () => {
    renderAt('/?teacher=mishel-fernandez');

    expect(currentAddress()).toBe('/teachers/mishel-fernandez');
  });

  it('shows Home for an id nobody has', () => {
    renderAt('/?teacher=nobody-by-that-name');

    expect(screen.getByRole('heading', { name: 'Novedades' })).toBeInTheDocument();
    expect(currentAddress()).toBe('/?teacher=nobody-by-that-name');
  });
});
