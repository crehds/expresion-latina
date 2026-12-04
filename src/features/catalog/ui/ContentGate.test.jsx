import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ContentContext } from '../composition/ContentProvider';
import ContentGate from './ContentGate';

const renderGate = (value) => render(
  <ContentContext.Provider value={value}>
    <ContentGate><p>La página</p></ContentGate>
  </ContentContext.Provider>,
);

describe('ContentGate', () => {
  it('shows the loader and not the page while the content loads', () => {
    const { container } = renderGate({ status: 'loading', retry: vi.fn() });

    expect(container.querySelector('.loader')).toBeInTheDocument();
    expect(screen.queryByText('La página')).not.toBeInTheDocument();
  });

  it('shows an error with a retry button when the content cannot load', async () => {
    const retry = vi.fn();
    renderGate({ status: 'error', retry });

    expect(screen.getByRole('alert')).toHaveTextContent('No pudimos cargar el contenido de la academia.');
    expect(screen.queryByText('La página')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('shows the page once the content is ready', () => {
    renderGate({ status: 'ready', retry: vi.fn() });

    expect(screen.getByText('La página')).toBeInTheDocument();
  });
});
