import { render, screen } from '@testing-library/react';

import AdminPage from './AdminPage';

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
});
