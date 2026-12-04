import { render, screen } from '@testing-library/react';

import Toolbar from './Toolbar';

describe('Toolbar', () => {
  it('renders the title as a level 2 heading', () => {
    render(<Toolbar title="Cursos" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Cursos' })).toBeInTheDocument();
  });

  it('renders the description and the actions when given', () => {
    render(<Toolbar title="Cursos" description="Gestiona los cursos" actions={<button type="button">Nuevo</button>} />);
    expect(screen.getByText('Gestiona los cursos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo' })).toBeInTheDocument();
  });

  it('renders nothing extra without them', () => {
    const { container } = render(<Toolbar title="Cursos" />);
    expect(container.querySelector('p')).toBeNull();
    expect(container.querySelector('.toolbar__actions')).toBeNull();
  });
});
