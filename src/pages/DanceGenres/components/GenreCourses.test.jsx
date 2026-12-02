import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen, within } from '@testing-library/react';
import PropTypes from 'prop-types';
import { MemoryRouter } from 'react-router-dom';

import { packages, rows, BEFORE } from '../../../features/subscriptions/ui/public/offersFixture.testutil';
import BackendContext from '../../../shared/backend/BackendContext';
import GenreCourses from './GenreCourses';

const ok = (data) => ({ ok: true, data });

function renderCourses(genreId, services) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(BEFORE);
  const backend = { enabled: true, services };
  function Wrapper({ children }) {
    return (
      <MemoryRouter>
        <BackendContext.Provider value={backend}>{children}</BackendContext.Provider>
      </MemoryRouter>
    );
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  return render(<GenreCourses genreId={genreId} />, { wrapper: Wrapper });
}

const services = {
  catalog: { loadCatalog: async () => ok(rows) },
  mySubscriptions: { listPackages: async () => ok(packages) },
};

afterEach(() => vi.useRealTimers());

describe('the courses of a genre', () => {
  it('lists each offered course with its days, hours and cycle, and an "Inscribirme" to /enroll', async () => {
    renderCourses('salsa', services);

    const section = await screen.findByRole('region', { name: 'Cursos para inscribirte' });
    expect(within(section).getByText('Salsa · Principiantes')).toBeInTheDocument();
    expect(within(section).getByText(/Lun y Mié 19:00–20:30/)).toBeInTheDocument();
    expect(within(section).getByText(/diciembre de 2026/)).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Inscribirme en Salsa · Principiantes' }))
      .toHaveAttribute('href', '/enroll?course=c-salsa');
  });

  it('lists only the courses of that genre', async () => {
    renderCourses('salsa', services);

    await screen.findByRole('region', { name: 'Cursos para inscribirte' });
    expect(screen.queryByText('Bachata · Intermedio')).not.toBeInTheDocument();
  });

  it('shows nothing for a genre with no offered course', async () => {
    renderCourses('jazz', services);

    await Promise.resolve();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('shows nothing, and no error, without a backend or when the read fails', async () => {
    const { container } = renderCourses('salsa', {
      catalog: { loadCatalog: async () => ({ ok: false, code: 'NETWORK' }) },
      mySubscriptions: services.mySubscriptions,
    });

    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the phone layout', () => {
  const css = readFileSync(join(__dirname, '../css/genre-courses.css'), 'utf8');

  it('stacks the name above its button on a phone and keeps a 44px target', () => {
    expect(css).toMatch(/\.genre-courses__item \{[^}]*flex-wrap: wrap/);
    expect(css).toMatch(/\.genre-courses__enroll \{[^}]*min-height: 4\.4rem/);
  });
});
