import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PageState from './PageState';

describe('PageState', () => {
  it('says it is loading as a status, with placeholder rows hidden from assistive technology', () => {
    const { container } = render(<PageState kind="loading" message="Cargando…" />);
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
    const placeholders = container.querySelector('.page-state__rows');
    expect(placeholders).toHaveAttribute('aria-hidden', 'true');
    expect(placeholders.children.length).toBeGreaterThan(0);
  });

  it('says the read failed as an alert and retries', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<PageState kind="error" message="No pudimos cargar." onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('says there is nothing and offers the page action', () => {
    render(<PageState kind="empty" message="Todavía no hay nada." action={<button type="button">Crear</button>} />);
    expect(screen.getByText('Todavía no hay nada.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('draws the placeholders in grey tokens without a red', () => {
    const css = readFileSync('src/components/PageState/css/page-state.css', 'utf8');
    expect(css).toMatch(/\.page-state__bar\s*\{[^}]*background:\s*var\(--surface-overlay\)/);
  });
});
