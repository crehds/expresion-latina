import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import SessionContext from '../../../features/accounts/composition/SessionProvider';
import SignUpNotice from './SignUpNotice';

// The owner's copy (odd/tasks/business-model-d5-single-classes L33, L34).
const SINGLE_CLASS_LINE = 'Para una clase suelta no hace falta: inscríbete desde su tarjeta, en «Ver y inscribirme».';

const renderNotice = (status, whatsappLink = 'https://wa.me/51999') => render(
  <SessionContext.Provider value={{ status }}>
    <MemoryRouter>
      <SignUpNotice whatsappLink={whatsappLink} />
    </MemoryRouter>
  </SessionContext.Provider>,
);

describe('SignUpNotice', () => {
  it.each(['idle', 'signed-out', 'error'])('tells a visitor (%s) how to sign up', (status) => {
    renderNotice(status);

    const notice = screen.getByRole('complementary', { name: '¿Quieres inscribirte?' });
    expect(notice).toHaveTextContent(`Para inscribirte en un curso, escríbenos por WhatsApp. ${SINGLE_CLASS_LINE}`);
    expect(screen.getByRole('link', { name: 'Escríbenos por WhatsApp' }))
      .toHaveAttribute('href', 'https://wa.me/51999');
    expect(screen.queryByText(/membresía/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ingresa/ })).not.toBeInTheDocument();
  });

  it('tells a person with an account how to add something to what they paid', () => {
    renderNotice('signed-in');

    const notice = screen.getByRole('complementary', { name: '¿Quieres sumar algo más?' });
    expect(notice).toHaveTextContent(
      `Para inscribirte en algo que no incluye lo que ya pagaste, escríbenos por WhatsApp. ${SINGLE_CLASS_LINE}`,
    );
    expect(screen.getByRole('link', { name: 'Escríbenos por WhatsApp' }))
      .toHaveAttribute('href', 'https://wa.me/51999');
  });

  it.each(['loading', 'disabled'])('is hidden while the session is %s', (status) => {
    renderNotice(status);

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('leaves the WhatsApp button out when the academy has no number', () => {
    renderNotice('idle', null);

    expect(screen.queryByRole('link', { name: 'Escríbenos por WhatsApp' })).not.toBeInTheDocument();
  });
});
