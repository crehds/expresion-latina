import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { ContentTestProvider } from '../../../features/catalog/composition/contentTestUtils';
import TeacherProfileOverlay, { teacherProfileLink } from './TeacherProfileOverlay';

function renderAt(path) {
  render(
    <ContentTestProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/somewhere"
            element={(
              <>
                <p>La página</p>
                <TeacherProfileOverlay />
              </>
)}
          />
          <Route path="/teachers/:teacherId" element={<p>Página del profesor</p>} />
        </Routes>
      </MemoryRouter>
    </ContentTestProvider>,
  );
}

describe('teacherProfileLink', () => {
  it('links a teacher to the teacher page', () => {
    expect(teacherProfileLink('/somewhere')({ id: 'mishel-fernandez' })).toEqual({ to: '/teachers/mishel-fernandez' });
  });
});

describe('TeacherProfileOverlay', () => {
  it('sends a link shared before the profile became a page to the teacher page', () => {
    renderAt('/somewhere?teacher=mishel-fernandez');

    expect(screen.getByText('Página del profesor')).toBeInTheDocument();
  });

  it('leaves the page as it is for an id nobody has', () => {
    renderAt('/somewhere?teacher=nobody-by-that-name');

    expect(screen.getByText('La página')).toBeInTheDocument();
  });
});
