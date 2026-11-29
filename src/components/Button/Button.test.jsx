import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Button from './Button';

describe('Button', () => {
  it('is a plain button that never submits a form by accident', () => {
    render(<Button>Guardar</Button>);
    expect(screen.getByRole('button', { name: 'Guardar' })).toHaveAttribute('type', 'button');
  });

  it('lets a form opt in to submitting', () => {
    render(<Button type="submit">Guardar</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'submit');
  });

  it.each(['primary', 'secondary', 'danger', 'ghost'])('renders the %s variant', (variant) => {
    render(<Button variant={variant}>Acción</Button>);
    expect(screen.getByRole('button')).toHaveClass(`button--${variant}`);
  });

  it('defaults to secondary and md, and sm is opt-in', () => {
    const { rerender } = render(<Button>Acción</Button>);
    expect(screen.getByRole('button')).toHaveClass('button--secondary', 'button--md');
    rerender(<Button size="sm">Acción</Button>);
    expect(screen.getByRole('button')).toHaveClass('button--sm');
  });

  it('passes the rest of the props through', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick} aria-label="Cerrar">x</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not fire when disabled', async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Acción</Button>);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });
});
