import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SlideOver from './SlideOver';

// eslint-disable-next-line react/prop-types
function Harness({ onClose = () => {} }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Abrir</button>
      <SlideOver open={open} title="Editar curso" onClose={() => { onClose(); setOpen(false); }} footer={<span>Pie</span>}>
        <input aria-label="Nombre" />
      </SlideOver>
    </>
  );
}

const native = () => {
  HTMLDialogElement.prototype.showModal = vi.fn(function showModal() { this.setAttribute('open', ''); });
  HTMLDialogElement.prototype.close = vi.fn(function close() { this.removeAttribute('open'); });
};
const stripNative = () => {
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
};

describe.each([['without native showModal', stripNative], ['with native showModal', native]])('SlideOver %s', (_n, setup) => {
  beforeEach(() => {
    setup();
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  });
  afterEach(() => stripNative());

  it('is hidden until opened, then named by its title', async () => {
    render(<Harness />);
    expect(screen.queryByRole('dialog', { name: 'Editar curso' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(screen.getByRole('dialog', { name: 'Editar curso' })).toBeInTheDocument();
    expect(screen.getByText('Pie')).toBeInTheDocument();
  });

  it('moves focus inside on open and back to the opener on close', async () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Abrir' });
    await userEvent.click(opener);
    expect(screen.getByRole('dialog', { name: 'Editar curso' }).contains(document.activeElement)).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(opener).toHaveFocus();
  });

  it('asks the parent to close from the close button', async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks the parent to close on Esc without closing by itself', async () => {
    const onClose = vi.fn();
    const { rerender } = render(<SlideOver open title="T" onClose={onClose}>x</SlideOver>);
    const dialog = screen.getByRole('dialog', { name: 'T' });
    const event = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(event);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    rerender(<SlideOver open={false} title="T" onClose={onClose}>x</SlideOver>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
