import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import OverviewTiles from './OverviewTiles';

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
}

const TILES = [
  {
    key: 'mon', title: 'Lunes', detail: '3 clases · 2 personas', to: '?view=focus&value=mon',
  },
  {
    key: 'tue', title: 'Martes', detail: '1 clase · 0 personas', to: '?view=focus&value=tue',
  },
];

function renderTiles(tiles = TILES) {
  return render(
    <MemoryRouter initialEntries={['/admin/attendance']}>
      <Routes>
        <Route
          path="/admin/attendance"
          element={(
            <>
              <OverviewTiles label="Días" tiles={tiles} />
              <Where />
            </>
          )}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('OverviewTiles', () => {
  it('is a list named by its label, one tile per group with its title and its numbers', () => {
    renderTiles();
    const list = screen.getByRole('list', { name: 'Días' });
    expect(within(list).getAllByRole('link').map((link) => link.textContent))
      .toEqual(['Lunes 3 clases · 2 personas', 'Martes 1 clase · 0 personas']);
  });

  it('opens the group from its tile, on the same page', async () => {
    renderTiles();
    await userEvent.click(screen.getByRole('link', { name: /^Martes/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/attendance?view=focus&value=tue');
  });

  it('has nothing to expand', () => {
    const { container } = renderTiles();
    expect(container.querySelector('details, [aria-expanded]')).toBeNull();
  });
});
