import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import SessionContext from '../../../features/accounts/composition/SessionProvider';
import VisitorNotice from './VisitorNotice';

const renderNotice = (status, whatsappLink = 'https://wa.me/51999') => render(
  <SessionContext.Provider value={{ status }}>
    <MemoryRouter>
      <VisitorNotice whatsappLink={whatsappLink} />
    </MemoryRouter>
  </SessionContext.Provider>,
);

describe('VisitorNotice', () => {
  it.each(['idle', 'signed-out', 'error'])('is shown to a visitor (%s)', (status) => {
    renderNotice(status);

    expect(screen.getByRole('heading', { name: 'Necesitas una membresía activa' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Escríbenos por WhatsApp' }))
      .toHaveAttribute('href', 'https://wa.me/51999');
    expect(screen.getByRole('link', { name: '¿Ya eres miembro? Ingresa para confirmar tu asistencia' }))
      .toHaveAttribute('href', '/login');
  });

  it.each(['signed-in', 'loading', 'disabled'])('is hidden for %s', (status) => {
    renderNotice(status);

    expect(screen.queryByRole('heading', { name: 'Necesitas una membresía activa' })).not.toBeInTheDocument();
  });

  it('leaves the WhatsApp button out when the academy has no number', () => {
    renderNotice('idle', null);

    expect(screen.queryByRole('link', { name: 'Escríbenos por WhatsApp' })).not.toBeInTheDocument();
  });
});
