import { readFileSync } from 'node:fs';
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SlideOver, { SlideOverActions } from './SlideOver';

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

  it('asks the parent to close on a click outside the panel, not on a click inside', async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    await userEvent.click(screen.getByLabelText('Nombre'));
    expect(onClose).not.toHaveBeenCalled();
    // The header, body and footer cover the panel, so a click whose target is the
    // dialog itself can only land on its backdrop.
    fireEvent.click(screen.getByRole('dialog'));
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

describe('SlideOver subtitle', () => {
  it('renders the subtitle in the header under the title, and names the dialog by the title only', () => {
    render(<SlideOver open title="Registrar pago" subtitle="Ana Torres" onClose={() => {}}>x</SlideOver>);
    const dialog = screen.getByRole('dialog', { name: 'Registrar pago' });
    const header = dialog.querySelector('header');
    expect(header).toContainElement(screen.getByText('Ana Torres'));
    const texts = [...header.querySelectorAll('h2, p')].map((node) => node.textContent);
    expect(texts).toEqual(['Registrar pago', 'Ana Torres']);
  });
});

describe('SlideOver styles', () => {
  // jsdom applies no CSS. Giving `.slide-over` a display overrides the browser's
  // own `dialog:not([open]) { display: none }`, which left the closed panel visible
  // over the admin screens; this pins the rule that hides it again.
  it('hides the closed panel', () => {
    // jsdom's import.meta.url is not a file: URL, so read from the repository root.
    const css = readFileSync('src/components/SlideOver/css/slide-over.css', 'utf8');
    expect(css).toMatch(/\.slide-over:not\(\[open\]\)\s*\{\s*display:\s*none;\s*\}/);
  });

  // The panel belongs to the right edge: the page it edits stays readable on the
  // left, and on a narrow screen the same rules make it cover the whole width.
  it('anchors the panel to the right edge and slides it in from there', () => {
    const css = readFileSync('src/components/SlideOver/css/slide-over.css', 'utf8');
    expect(css).toMatch(/\.slide-over\s*\{[^}]*width:\s*min\(48rem,\s*100%\);[^}]*margin:\s*0 0 0 auto;/);
    expect(css).toMatch(/@keyframes slide-over-in\s*\{\s*from\s*\{\s*transform:\s*translateX\(100%\);/);
    expect(css).toMatch(/@keyframes slide-over-out\s*\{[^@]*to\s*\{\s*transform:\s*translateX\(100%\);/);
  });

  // A long form scrolls inside the panel; its actions stick to the panel's bottom
  // edge, and the body leaves no padding under them to scroll through.
  it('keeps the form actions in view at the bottom of the panel', () => {
    const css = readFileSync('src/components/SlideOver/css/slide-over.css', 'utf8');
    expect(css).toMatch(/\.slide-over__actions\s*\{[^}]*position:\s*sticky;[^}]*bottom:\s*0;/);
    expect(css).toMatch(/\.slide-over__body:has\(\.slide-over__actions\)\s*\{\s*padding-bottom:\s*0;\s*\}/);
  });
});

describe('SlideOver layout', () => {
  // A title alone stays centered with "Cerrar"; a subtitle under it aligns the pair to the top.
  it('centers a lone title with the close button, and tops a title with a subtitle', () => {
    const css = readFileSync('src/components/SlideOver/css/slide-over.css', 'utf8');
    expect(css).toMatch(/\.slide-over__header\s*\{[^}]*align-items:\s*center;/);
    expect(css).toMatch(/\.slide-over__header:has\(\.slide-over__subtitle\)\s*\{\s*align-items:\s*flex-start;\s*\}/);
  });

  // A short form still ends at the panel's bottom edge, and on the phone the panel is the
  // full-screen sheet of the mockups.
  it('pins the actions to the bottom of a short form and covers the screen on the phone', () => {
    const css = readFileSync('src/components/SlideOver/css/slide-over.css', 'utf8');
    expect(css).toMatch(/\.slide-over__actions\s*\{[^}]*margin-top:\s*auto;/);
    expect(css).toMatch(/@media \(max-width: 899\.98px\)\s*\{\s*\.slide-over\s*\{[^}]*width:\s*100%;/);
  });
});

describe('SlideOverActions', () => {
  it('holds the buttons of a form in the panel in its sticky bar', () => {
    render(
      <SlideOver open title="Nuevo" onClose={() => {}}>
        <form>
          <input aria-label="Nombre" />
          <SlideOverActions><button type="submit">Guardar</button></SlideOverActions>
        </form>
      </SlideOver>,
    );
    const button = screen.getByRole('button', { name: 'Guardar' });
    expect(button.parentElement).toHaveClass('slide-over__actions');
  });
});
