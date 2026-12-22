import { render, screen } from '@testing-library/react';

import { ContentContext } from '../../../features/catalog/composition/ContentProvider';
import Info from './Info';

/*
 * The contact page's WhatsApp row. It used to be gated on the raw studio cell
 * while its href came from the derived link, so a cell carrying no number —
 * a dash, a note, a stray space — rendered something that looks like a link
 * and is not one: no href, not focusable, not announced as a link, inert to
 * a tap.
 */
const renderInfo = (whatsapp, whatsappLink, social = {}) => render(
  <ContentContext.Provider
    value={{
      studio: {
        whatsapp, address: 'Av. Palmeras 3839', email: 'hola@ejemplo.com', social,
      },
      whatsappLink,
    }}
  >
    <Info />
  </ContentContext.Provider>,
);

describe('the contact details', () => {
  it('offers the number as a link when there is one', () => {
    renderInfo('+51 960 507 583', 'https://wa.me/51960507583');

    expect(screen.getByRole('link', { name: /960 507 583/ }))
      .toHaveAttribute('href', 'https://wa.me/51960507583');
  });

  it('shows no whatsapp row at all when the cell carries no number', () => {
    renderInfo('-', null);

    expect(screen.queryByText('-')).not.toBeInTheDocument();
  });

  it('never renders an anchor without an href', () => {
    renderInfo('preguntar por WhatsApp', null);

    screen.queryAllByRole('link').forEach((link) => {
      expect(link).toHaveAttribute('href');
    });
  });

  it('keeps the rest of the details when there is no number', () => {
    renderInfo(null, null);

    expect(screen.getByText('Av. Palmeras 3839')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'hola@ejemplo.com' })).toBeInTheDocument();
  });

  it('names each network by the account its link points at', () => {
    renderInfo(null, null, {
      facebook: 'https://www.facebook.com/academia.peru/', instagram: 'https://www.instagram.com/academia',
    });

    expect(screen.getByRole('link', { name: 'academia.peru' })).toHaveAttribute('href', 'https://www.facebook.com/academia.peru/');
    expect(screen.getByRole('link', { name: 'academia' })).toHaveAttribute('href', 'https://www.instagram.com/academia');
  });

  it.each([
    'https://www.facebook.com/profile.php?id=100063',
    'https://www.facebook.com/people/Academia/100063/',
  ])('names the network when %s carries no account name', (facebook) => {
    renderInfo(null, null, { facebook, instagram: 'https://www.instagram.com/academia' });

    expect(screen.getByRole('link', { name: 'Facebook' })).toHaveAttribute('href', facebook);
  });
});
