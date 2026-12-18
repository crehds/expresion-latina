import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { ContentTestProvider } from '../../features/catalog/composition/contentTestUtils';
import BackendContext from '../../shared/backend/BackendContext';
import Home from './Home';

// A Tuesday, so the today strip has classes on it.
const TUESDAY = new Date('2025-10-07T12:00:00');

beforeEach(() => {
  // Only the clock is faked. Faking timers as well would hang userEvent.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TUESDAY);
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

const POSTERS = [
  {
    id: 'b', url: 'https://cdn.test/news/b.png', description: 'Afiche de la inscripción de enero.',
  },
  {
    id: 'a', url: 'https://cdn.test/news/a.jpg', description: 'Afiche de la fiesta de fin de año.',
  },
];

// The home page reads the visible posters through the news service (a stand-in here).
const renderAt = (entry, listVisible = async () => ({ ok: true, data: POSTERS })) => {
  const services = { news: { listVisible: vi.fn(listVisible) } };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={[entry]}>
        <ContentTestProvider>
          <Home />
          <LocationProbe />
        </ContentTestProvider>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return services;
};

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

  it('shows Home for an id nobody has', async () => {
    renderAt('/?teacher=nobody-by-that-name');

    expect(await screen.findByRole('heading', { name: 'Novedades' })).toBeInTheDocument();
    expect(currentAddress()).toBe('/?teacher=nobody-by-that-name');
  });
});

describe('Home showing the posters of Novedades', () => {
  const novedades = () => screen.queryByRole('region', { name: 'Novedades' });

  it('shows the visible posters in the order they come, each described by its description', async () => {
    const services = renderAt('/');

    const section = await screen.findByRole('region', { name: 'Novedades' });
    const images = within(section).getAllByRole('img');
    expect(images.map((image) => [image.getAttribute('src'), image.getAttribute('alt')])).toEqual([
      ['https://cdn.test/news/b.png', 'Afiche de la inscripción de enero.'],
      ['https://cdn.test/news/a.jpg', 'Afiche de la fiesta de fin de año.'],
    ]);
    expect(services.news.listVisible).toHaveBeenCalledTimes(1);
  });

  it('describes a poster without a description as a poster of the academy', async () => {
    renderAt('/', async () => ({
      ok: true, data: [{ id: 'c', url: 'https://cdn.test/news/c.jpg', description: null }],
    }));

    const section = await screen.findByRole('region', { name: 'Novedades' });
    expect(within(section).getByRole('img')).toHaveAttribute('alt', 'Afiche de la academia');
  });

  it('leaves the section out when no poster is visible', async () => {
    const services = renderAt('/', async () => ({ ok: true, data: [] }));

    await vi.waitFor(() => expect(services.news.listVisible).toHaveBeenCalled());
    await screen.findByRole('region', { name: 'Hoy, martes' });
    expect(novedades()).not.toBeInTheDocument();
  });

  it('leaves the section out when the posters cannot be read', async () => {
    const services = renderAt('/', async () => ({ ok: false, code: 'NETWORK' }));

    await vi.waitFor(() => expect(services.news.listVisible).toHaveBeenCalled());
    expect(novedades()).not.toBeInTheDocument();
  });

  it('leaves the section out where the app has no backend', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ContentTestProvider>
          <Home />
        </ContentTestProvider>
      </MemoryRouter>,
    );

    expect(novedades()).not.toBeInTheDocument();
  });
});
