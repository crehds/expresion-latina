import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';

import RowActions from './RowActions';

describe('RowActions', () => {
  it('renders its buttons in one group', () => {
    render(
      <RowActions>
        <button type="button">Editar</button>
        <button type="button">Eliminar</button>
      </RowActions>,
    );
    const group = screen.getByRole('group');
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Editar', 'Eliminar']);
  });
});

describe('RowActions styles', () => {
  // jsdom applies no CSS: the gap is what keeps two buttons from touching (S1).
  it('spaces its buttons by a step of the spacing scale', () => {
    const css = readFileSync('src/components/RowActions/css/row-actions.css', 'utf8');
    expect(css).toMatch(/\.row-actions\s*\{[^}]*gap:\s*var\(--space-xs\)/);
  });
});
