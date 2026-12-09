import { readFileSync } from 'node:fs';

import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import AdminPage from './AdminPage';
import { AdminBarContext } from './AdminBar';

// A worded action in the phone bar stays on one line ("Eliminar profesor" broke in two);
// the title, not the action, gives way.
describe('AdminBar stylesheet', () => {
  it('keeps a worded action on one line', () => {
    const css = readFileSync('src/components/AdminPage/css/admin-bar.css', 'utf8');
    expect(css).toMatch(/\.admin-bar__actions \.button\s*\{[^}]*white-space:\s*nowrap;/);
  });

  // The owner, 2026-12-09: the "+" shows only on an action that creates something, so a
  // primary "Guardar" in the bar keeps its words.
  it('draws the "+" only on an action marked as creating something', () => {
    const css = readFileSync('src/components/AdminPage/css/admin-bar.css', 'utf8');
    expect(css).not.toMatch(/\.admin-bar__actions \.button--primary\s*[{:]/);
    expect(css).toMatch(/\.admin-bar__actions \.button\[data-creates\]\s*\{[^}]*font-size:\s*0;/);
    expect(css).toMatch(/\.admin-bar__actions \.button\[data-creates\]::after\s*\{/);
  });
});

describe('AdminPage', () => {
  it('is a region named by the toolbar title', () => {
    render(<AdminPage title="Cursos"><p>Contenido</p></AdminPage>);
    expect(screen.getByRole('region', { name: 'Cursos' })).toHaveTextContent('Contenido');
    expect(screen.getByRole('heading', { level: 2, name: 'Cursos' })).toBeInTheDocument();
  });

  it('passes description and actions to the toolbar', () => {
    render(<AdminPage title="Cursos" description="Todos" actions={<button type="button">Nuevo</button>} />);
    expect(screen.getByText('Todos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo' })).toBeInTheDocument();
  });

  it('leaves the back link to the page on a wide screen', () => {
    render(<AdminPage title="Ana" back={{ to: '/admin/people', label: 'Volver a personas' }} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  // The frame hands out its top bar only on a phone (AdminFrame tests the width); here, any slot.
  describe('in the top bar the admin frame offers on a phone', () => {
    const inPhoneBar = (ui) => {
      const bar = document.body.appendChild(document.createElement('div'));
      render(
        <MemoryRouter>
          <AdminBarContext.Provider value={bar}>{ui}</AdminBarContext.Provider>
        </MemoryRouter>,
      );
      return bar;
    };

    it('shows the title as the level 1 heading, the description under it and the actions', () => {
      const bar = inPhoneBar(
        <AdminPage title="Personas" description="21 personas" actions={<button type="button">Nueva persona</button>}>
          <p>Contenido</p>
        </AdminPage>,
      );

      expect(within(bar).getByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
      expect(within(bar).getByText('21 personas')).toBeInTheDocument();
      expect(within(bar).getByRole('button', { name: 'Nueva persona' })).toBeInTheDocument();
      // Moved, not copied: the region keeps its name and content, and no toolbar of its own.
      const region = screen.getByRole('region', { name: 'Personas' });
      expect(region).toHaveTextContent('Contenido');
      expect(within(region).queryByRole('heading')).not.toBeInTheDocument();
      expect(within(region).queryByRole('button')).not.toBeInTheDocument();
    });

    it('starts with the back link of a detail page, where the menu button would be', () => {
      const bar = inPhoneBar(<AdminPage title="Ana" back={{ to: '/admin/people', label: 'Volver a personas' }} />);

      const back = within(bar).getByRole('link', { name: 'Volver a personas' });
      expect(back).toHaveAttribute('href', '/admin/people');
      expect(bar.querySelector('a, button, h1')).toBe(back);
    });
  });
});
