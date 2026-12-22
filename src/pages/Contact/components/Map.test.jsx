import { render, screen } from '@testing-library/react';

import { ContentContext } from '../../../features/catalog/composition/ContentProvider';
import Map from './Map';

const renderMap = (mapEmbedUrl) => render(
  <ContentContext.Provider value={{ studio: { name: 'Academia', address: 'Av. Uno 1', mapEmbedUrl } }}>
    <Map />
  </ContentContext.Provider>,
);

describe('the contact map', () => {
  it('frames the map of the studio', () => {
    renderMap('https://www.google.com/maps/embed?pb=1');

    expect(screen.getByTitle('Mapa de Academia')).toHaveAttribute('src', 'https://www.google.com/maps/embed?pb=1');
  });

  it('shows the address alone when the studio has no map', () => {
    renderMap(null);

    expect(screen.queryByTitle('Mapa de Academia')).not.toBeInTheDocument();
    expect(screen.getByText('Av. Uno 1')).toBeInTheDocument();
  });
});
