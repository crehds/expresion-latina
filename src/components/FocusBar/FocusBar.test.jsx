import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import FocusBar from './FocusBar';

function Where() {
  const { search } = useLocation();
  return <p data-testid="where">{search}</p>;
}

const ITEMS = ['mon', 'tue', 'wed'].map((key) => ({ key, label: key.toUpperCase(), to: `?value=${key}` }));
const BACK = { label: 'Semana', to: '?view=overview' };
const STEPS = { previous: 'Día anterior', next: 'Día siguiente' };

function renderBar({ current = 'tue', steps = undefined } = {}) {
  return render(
    <MemoryRouter initialEntries={['/admin/attendance?value=tue']}>
      <Routes>
        <Route
          path="/admin/attendance"
          element={(
            <>
              <FocusBar label="Días" back={BACK} items={ITEMS} current={current} steps={steps} />
              <Where />
            </>
          )}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('FocusBar', () => {
  it('is a navigation named by its label, every group a link and the focused one current', () => {
    renderBar();
    const nav = screen.getByRole('navigation', { name: 'Días' });
    const strip = within(nav).getByRole('list');
    expect(within(strip).getAllByRole('link').map((link) => link.textContent)).toEqual(['MON', 'TUE', 'WED']);
    expect(within(strip).getByRole('link', { name: 'TUE' })).toHaveAttribute('aria-current', 'page');
    expect(within(strip).getByRole('link', { name: 'MON' })).not.toHaveAttribute('aria-current');
  });

  it('switches to another group without going back', async () => {
    renderBar();
    await userEvent.click(screen.getByRole('link', { name: 'WED' }));
    expect(screen.getByTestId('where')).toHaveTextContent('?value=wed');
  });

  it('goes back to the overview from its back link, the arrow hidden from screen readers', async () => {
    renderBar();
    const back = screen.getByRole('link', { name: 'Semana' });
    expect(back).toHaveTextContent('‹ Semana');
    await userEvent.click(back);
    expect(screen.getByTestId('where')).toHaveTextContent('?view=overview');
  });

  it('offers no previous or next without steps', () => {
    renderBar();
    expect(screen.queryByRole('link', { name: 'Día anterior' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Día siguiente' })).not.toBeInTheDocument();
  });

  it('steps to the previous and the next group, and leaves out the step past either end', async () => {
    renderBar({ steps: STEPS });
    expect(screen.getByRole('link', { name: 'Día anterior' })).toHaveAttribute('href', '/admin/attendance?value=mon');
    await userEvent.click(screen.getByRole('link', { name: 'Día siguiente' }));
    expect(screen.getByTestId('where')).toHaveTextContent('?value=wed');
  });

  it('has no previous on the first group and no next on the last', () => {
    const { unmount } = renderBar({ steps: STEPS, current: 'mon' });
    expect(screen.queryByRole('link', { name: 'Día anterior' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Día siguiente' })).toBeInTheDocument();
    unmount();
    renderBar({ steps: STEPS, current: 'wed' });
    expect(screen.getByRole('link', { name: 'Día anterior' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Día siguiente' })).not.toBeInTheDocument();
  });
});
