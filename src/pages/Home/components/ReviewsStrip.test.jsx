import { render, screen } from '@testing-library/react';

import { ContentContext } from '../../../features/catalog/composition/ContentProvider';
import ReviewsStrip from './ReviewsStrip';

const renderStrip = (reviews) => render(
  <ContentContext.Provider value={{ reviews }}><ReviewsStrip /></ContentContext.Provider>,
);

describe('the reviews of the home page', () => {
  it('leaves the section out when there are none', () => {
    const { container } = renderStrip([]);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows each opinion with its author and where it was left', () => {
    renderStrip([
      {
        id: 'r1', author: 'Ana', text: 'Muy bien', source: 'Google', sourceUrl: 'https://g.page/a',
      },
      {
        id: 'r2', author: 'Luz', text: 'Volveré', source: 'En la academia', sourceUrl: null,
      },
    ]);

    expect(screen.getByRole('region', { name: 'Lo que dicen' })).toBeInTheDocument();
    expect(screen.getByText('Muy bien')).toBeInTheDocument();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Google' })).toHaveAttribute('href', 'https://g.page/a');
    expect(screen.getByText('En la academia')).toBeInTheDocument();
  });
});
