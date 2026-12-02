import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import { ContentTestProvider } from '../../features/catalog/composition/contentTestUtils';
import {
  BEFORE, packages, rows,
} from '../../features/subscriptions/ui/public/offersFixture.testutil';
import BackendContext from '../../shared/backend/BackendContext';
import DanceGenres from './DanceGenres';

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ContentTestProvider>
        <Where />
        <Routes>
          <Route path="/dances/*" element={<DanceGenres />} />
        </Routes>
      </ContentTestProvider>
    </MemoryRouter>,
  );
}

describe('DanceGenres', () => {
  it('lists every genre', () => {
    renderAt('/dances');

    expect(screen.getByText('Salsa')).toBeInTheDocument();
    expect(screen.getByText('Latin Urban')).toBeInTheDocument();
  });

  // The genre used to be addressed by display name, so "Latin Urban" reached
  // the route percent-encoded and resolved to nothing.
  it('links to a genre by slug, not by display name', () => {
    renderAt('/dances');

    expect(screen.getByText('Latin Urban').closest('a'))
      .toHaveAttribute('href', '/dances/latin-urban/videos');
  });

  describe('enrolling from the page of a genre', () => {
    afterEach(() => vi.useRealTimers());

    it('offers "Inscribirme" for its course and leads to the enrollment of that course', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(BEFORE);
      const backend = {
        enabled: true,
        services: {
          catalog: { loadCatalog: async () => ({ ok: true, data: rows }) },
          mySubscriptions: { listPackages: async () => ({ ok: true, data: packages }) },
        },
      };
      render(
        <MemoryRouter initialEntries={['/dances/salsa/videos']}>
          <BackendContext.Provider value={backend}>
            <ContentTestProvider>
              <Routes>
                <Route path="/dances/*" element={<DanceGenres />} />
              </Routes>
            </ContentTestProvider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );

      expect(await screen.findByRole('link', { name: 'Inscribirme en Salsa · Principiantes' }))
        .toHaveAttribute('href', '/enroll?course=c-salsa');
      expect(screen.getByRole('heading', { name: 'Salsa' })).toBeInTheDocument();
    });
  });

  describe('the videos of a genre', () => {
    // Guards the route parameter name against the component that reads it.
    it('resolves the slug in the url and shows the genre name', () => {
      renderAt('/dances/latin-urban/videos');

      expect(screen.getByRole('heading', { name: 'Latin Urban' })).toBeInTheDocument();
    });

    it('says so when a genre has no videos yet', () => {
      renderAt('/dances/salsa/videos');

      expect(screen.getByText(/Todavía no hay videos/)).toBeInTheDocument();
    });

    it('shows the videos a genre does have', () => {
      const { container } = renderAt('/dances/ladies/videos');

      expect(container.querySelectorAll('video')).toHaveLength(1);
      expect(screen.queryByText(/Todavía no hay videos/)).not.toBeInTheDocument();
    });

    it('does not pretend an unknown genre exists', () => {
      renderAt('/dances/tango/videos');

      expect(screen.getByRole('heading', { name: /no encontrado/i })).toBeInTheDocument();
    });

    describe('the teachers of a genre', () => {
      const teacherLinks = () => screen.getAllByRole('link', { name: /.+/ })
        .filter((link) => link.getAttribute('href')?.includes('teacher='));

      it('opens the profile over the genre page instead of leaving it', async () => {
        const user = userEvent.setup();
        renderAt('/dances/salsa/videos');
        const [link] = teacherLinks();
        const name = link.querySelector('.dance-videos__teacher-name').textContent;

        await user.click(link);

        expect(screen.getByRole('dialog', { name })).toBeInTheDocument();
        expect(screen.getByTestId('where').textContent).toMatch(/^\/dances\/salsa\/videos\?teacher=/);
        expect(screen.getByRole('heading', { name: 'Salsa' })).toBeInTheDocument();
      });

      it('closing the profile returns to the bare genre page', async () => {
        const user = userEvent.setup();
        renderAt('/dances/salsa/videos');

        await user.click(teacherLinks()[0]);
        await user.click(screen.getByRole('button', { name: 'Cerrar' }));

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByTestId('where').textContent).toBe('/dances/salsa/videos');
      });

      it('comes before the videos', () => {
        // Salsa has no footage of its own, so it shows the academy reel: still videos.
        renderAt('/dances/salsa/videos');
        const heading = screen.getByRole('heading', { name: 'Quién la dicta' });
        const video = document.querySelector('video');

        expect(heading.compareDocumentPosition(video)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      });
    });

    it('offers a named way back to every class', () => {
      renderAt('/dances/salsa/videos');

      expect(screen.getByRole('link', { name: /Todas las clases/ }))
        .toHaveAttribute('href', '/dances');
    });
  });
});
