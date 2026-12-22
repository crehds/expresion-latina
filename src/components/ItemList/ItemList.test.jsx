import { render, screen, within } from '@testing-library/react';

import ItemList, { ItemListRow } from './ItemList';

describe('ItemList', () => {
  it('lists each row: its picture, texts, state and actions', () => {
    render(
      <ItemList label="Lista de videos" emptyMessage="Todavía no hay videos.">
        {['Uno', 'Dos'].map((title) => (
          <ItemListRow
            key={title}
            media={<img src="/x.jpg" alt="" />}
            title={title}
            body="Texto"
            meta="Posición 1"
            status={{ label: 'YouTube', tone: 'accent' }}
          >
            <button type="button">Editar</button>
          </ItemListRow>
        ))}
      </ItemList>,
    );

    const rows = within(screen.getByRole('list', { name: 'Lista de videos' })).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent))
      .toEqual(['UnoTextoPosición 1YouTubeEditar', 'DosTextoPosición 1YouTubeEditar']);
    expect(rows[0].querySelector('img')).toBeInTheDocument();
    expect(screen.queryByText('Todavía no hay videos.')).not.toBeInTheDocument();
  });

  it('says it is empty', () => {
    render(<ItemList label="Lista de videos" emptyMessage="Todavía no hay videos.">{[]}</ItemList>);

    expect(within(screen.getByRole('list')).getByText('Todavía no hay videos.')).toBeInTheDocument();
  });
});
