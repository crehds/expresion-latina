import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { ContentTestProvider } from '../../features/catalog/composition/contentTestUtils';
import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import ContentGate from '../../features/catalog/ui/ContentGate';
import TeacherPage from './TeacherPage';
import Teachers from './Teachers';

/*
 * No matchMedia setup here any more. The page used to read it on construction
 * to choose between a grid and a phone-only carousel; the carousel is gone and
 * one grid serves every width, so a mock claiming the page is viewport
 * sensitive would only tell a future reader something untrue.
 */
const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <ContentTestProvider>
      <Routes>
        <Route path="/teachers" element={<Teachers />} />
        <Route path="/teachers/:teacherId" element={<TeacherPage />} />

      </Routes>
    </ContentTestProvider>
  </MemoryRouter>,
);

describe('the faculty list', () => {
  it('links each teacher to their own page', () => {
    renderAt('/teachers');

    expect(screen.getByRole('link', { name: /Omar López/ })).toHaveAttribute('href', '/teachers/omar-lopez');
  });

  it('opens a teacher\'s page when its link is followed', async () => {
    renderAt('/teachers');

    await userEvent.click(screen.getByRole('link', { name: /Omar López/ }));

    expect(screen.getByRole('heading', { level: 1, name: 'Omar López' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Profesores' })).not.toBeInTheDocument();
  });
});

describe('a teacher page', () => {
  // This is what makes the link from a class in the schedule work at all, and
  // what lets a visitor send one teacher to a friend.
  it('opens from its own url', () => {
    renderAt('/teachers/omar-lopez');

    expect(screen.getByRole('heading', { level: 1, name: 'Omar López' })).toBeInTheDocument();
  });

  it('goes back to the faculty from its link', async () => {
    renderAt('/teachers/omar-lopez');

    await userEvent.click(screen.getByRole('link', { name: 'Todos los profesores' }));

    expect(screen.getByRole('heading', { name: 'Profesores' })).toBeInTheDocument();
  });

  it('shows the not-found treatment when the id is unknown', () => {
    renderAt('/teachers/nobody');

    expect(screen.getByRole('heading', { level: 1, name: 'No encontramos esta página' })).toBeInTheDocument();
  });
});

// The page is gated on the academy's content (S11): the house loader while it
// loads, and an error with a retry when the database cannot be read.
describe('the faculty while its content is not ready', () => {
  const renderGated = (value) => render(
    <MemoryRouter initialEntries={['/teachers']}>
      <ContentContext.Provider value={value}>
        <ContentGate><Teachers /></ContentGate>
      </ContentContext.Provider>
    </MemoryRouter>,
  );

  it('shows the loader and no teacher while loading', () => {
    const { container } = renderGated({ status: 'loading', retry: vi.fn() });

    expect(container.querySelector('.loader')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Profesores' })).not.toBeInTheDocument();
  });

  it('shows an error and retries when the content could not be read', async () => {
    const retry = vi.fn();
    renderGated({ status: 'error', retry });

    expect(screen.getByRole('alert')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
