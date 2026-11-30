import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import Disclosure from './Disclosure';

describe('Disclosure', () => {
  it('shows only its one-line summary while closed', () => {
    render(<Disclosure summary="Lunes · 3 clases"><p>Salsa 19:00</p></Disclosure>);
    expect(screen.getByText('Lunes · 3 clases')).toBeVisible();
    expect(screen.getByText('Salsa 19:00')).not.toBeVisible();
  });

  it('opens and closes from its summary', async () => {
    const user = userEvent.setup();
    render(<Disclosure summary="Lunes · 3 clases"><p>Salsa 19:00</p></Disclosure>);
    await user.click(screen.getByText('Lunes · 3 clases'));
    expect(screen.getByText('Salsa 19:00')).toBeVisible();
    await user.click(screen.getByText('Lunes · 3 clases'));
    expect(screen.getByText('Salsa 19:00')).not.toBeVisible();
  });

  it('is built on the native details element, so the keyboard works by construction', () => {
    const { container } = render(<Disclosure summary="Lunes"><p>x</p></Disclosure>);
    expect(container.querySelector('details > summary')).toHaveTextContent('Lunes');
  });

  it('opens when `open` turns true and still toggles by click afterwards', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Disclosure summary="Lunes"><p>Salsa 19:00</p></Disclosure>);
    rerender(<Disclosure summary="Lunes" open><p>Salsa 19:00</p></Disclosure>);
    expect(screen.getByText('Salsa 19:00')).toBeVisible();
    await user.click(screen.getByText('Lunes'));
    expect(screen.getByText('Salsa 19:00')).not.toBeVisible();
  });
});
