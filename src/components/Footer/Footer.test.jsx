import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import Footer from './Footer';

/*
 * The footer is on every page, and every field it shows but the studio name
 * may be empty. A studio published without a WhatsApp number should
 * lose that one line; it should not take the bottom of all five routes with
 * it. That is the same contract that broke the Hero once, which is why both
 * halves of it are pinned here rather than left to the happy path.
 */
const renderFooter = (content) => render(
  <MemoryRouter>
    <ContentContext.Provider value={content}><Footer /></ContentContext.Provider>
  </MemoryRouter>,
);

const FULL = {
  studio: {
    name: 'Expresión Latina',
    address: 'Av. Palmeras 3839',
    city: 'Lima',
    country: 'Perú',
    email: 'hola@ejemplo.com',
    whatsapp: '+51 960 507 583',
    social: { facebook: 'https://facebook.com/x', instagram: 'https://instagram.com/x' },
  },
  whatsappLink: 'https://wa.me/51960507583',
};

const EMPTY = {
  studio: {
    name: 'Expresión Latina',
    address: null,
    city: null,
    country: null,
    email: null,
    whatsapp: null,
    social: {},
  },
  whatsappLink: null,
};

describe('a studio with its details published', () => {
  beforeEach(() => renderFooter(FULL));

  it('offers the number as something to tap, not to copy out', () => {
    expect(screen.getByRole('link', { name: /960 507 583/ }))
      .toHaveAttribute('href', 'https://wa.me/51960507583');
  });

  it('sends the address to a map rather than printing it', () => {
    expect(screen.getByRole('link', { name: /Av\. Palmeras/ }))
      .toHaveAttribute('href', expect.stringContaining('google.com/maps'));
  });

  it('has a Legal column linking to the terms and the privacy notice', () => {
    expect(screen.getByText('Legal')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Términos y condiciones' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Aviso de privacidad' })).toHaveAttribute('href', '/privacy');
  });

  it('keeps the social links it always had', () => {
    expect(screen.getByRole('link', { name: /Facebook/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Instagram/ })).toBeInTheDocument();
  });
});

describe('a studio with no contact details', () => {
  beforeEach(() => renderFooter(EMPTY));

  it('still renders its name', () => {
    expect(screen.getByText('Expresión Latina')).toBeInTheDocument();
  });

  it('shows no links but the legal ones rather than links to nowhere', () => {
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href')))
      .toEqual(['/terms', '/privacy']);
  });
});

// The content comes from the database (odd/tasks/site-content-db S4): the footer is outside the
// pages' gate, so it must stand on its own while nothing has arrived or the read failed.
describe.each(['loading', 'error'])('while the content is %s', (status) => {
  it('keeps the legal links and shows no contact details', () => {
    renderFooter({ status, retry: () => {} });

    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href')))
      .toEqual(['/terms', '/privacy']);
    expect(screen.queryByText('Escríbenos')).not.toBeInTheDocument();
  });
});
