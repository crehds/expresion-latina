import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import SessionContext from '../../features/accounts/composition/SessionProvider';
import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import BackendContext from '../../shared/backend/BackendContext';
import SingleClass from './SingleClass';

// Cloudflare's script cannot load in a test: the widget hands over a token as soon as it is drawn.
vi.mock('../../features/singleClasses/ui/public/TurnstileWidget', async () => {
  const { useEffect } = await import('react');
  return {
    default: function FakeWidget({ onToken }) {
      useEffect(() => { onToken('tok'); }, [onToken]);
      return <div>widget</div>;
    },
  };
});

const OFFER = {
  id: 'k1',
  name: 'Taller de giros de salsa',
  genreId: 'salsa',
  teacherId: 'val',
  date: '2026-12-12',
  start: '19:00',
  end: '21:00',
  price: 35,
  places: 20,
  placesLeft: 2,
};
const content = (offers, cancelled) => ({
  status: 'ready',
  retry: () => {},
  studio: { whatsapp: '+51 960 507 583' },
  whatsappLink: 'https://wa.me/51960507583',
  singleClasses: offers,
  cancelledSingleClasses: cancelled,
  getGenreById: () => ({ name: 'Salsa' }),
  getTeacherById: () => ({ name: 'Valeria Montoya Ríos' }),
});
const GUEST = { status: 'signed-out', session: null, profile: null };
const MEMBER = {
  status: 'signed-in',
  session: { userId: 'u1', email: 'ana.quispe@example.test' },
  profile: { id: 'u1', fullName: 'Ana Quispe Mamani' },
};
const ok = (data) => ({ ok: true, data });

function setup({
  session = GUEST, offers = [OFFER], cancelled = [], signUp = {},
} = {}) {
  const singleClassSignUp = {
    signUpAsGuest: vi.fn(async () => ok('ok')),
    signUpAsMember: vi.fn(async () => ok('ok')),
    ...signUp,
  };
  const start = vi.fn(async () => {});
  const signOut = vi.fn(async () => ok(null));
  const backend = { enabled: true, services: { singleClassSignUp } };
  const sessionValue = { ...session, start, signOut };
  const contentValue = content(offers, cancelled);
  function Wrapper({ children }) {
    return (
      <MemoryRouter initialEntries={['/single-classes/k1']}>
        <BackendContext.Provider value={backend}>
          <ContentContext.Provider value={contentValue}>
            <SessionContext.Provider value={sessionValue}>
              <Routes>
                <Route path="/single-classes/:classId" element={children} />
                <Route path="/schedules" element={<p>horarios</p>} />
              </Routes>
            </SessionContext.Provider>
          </ContentContext.Provider>
        </BackendContext.Provider>
      </MemoryRouter>
    );
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  render(<SingleClass />, { wrapper: Wrapper });
  return { singleClassSignUp, signOut };
}

const fill = async (user, { phone = '+51 999 888 777', email = '' } = {}) => {
  await user.type(screen.getByLabelText('Nombre'), 'Marcela');
  await user.type(screen.getByLabelText('Apellido'), 'Rojas');
  if (phone) await user.type(screen.getByLabelText('WhatsApp'), phone);
  if (email) await user.type(screen.getByLabelText('Correo'), email);
  await user.click(screen.getByRole('checkbox', { name: /Acepto los términos y condiciones/ }));
  await user.click(screen.getByRole('checkbox', { name: /Acepto el aviso de privacidad/ }));
};

describe('SingleClass, a visitor', () => {
  it('shows the class and the form, with both required boxes linking to the terms and the notice', async () => {
    setup();

    expect(await screen.findByRole('heading', { level: 1, name: 'Taller de giros de salsa' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Inscríbete sin cuenta' })).toBeInTheDocument();
    const aside = screen.getByRole('complementary', { name: 'La clase' });
    expect(aside).toHaveTextContent('Valeria Montoya Ríos');
    expect(aside).toHaveTextContent('Sábado 12 de diciembre de 2026');
    expect(aside).toHaveTextContent('19:00 a 21:00');
    expect(aside).toHaveTextContent('S/ 35.00');
    expect(aside).toHaveTextContent('Quedan 2 lugares');
    expect(screen.getByRole('link', { name: 'términos y condiciones' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'aviso de privacidad' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('checkbox', { name: /Quiero recibir novedades y promociones de la academia por WhatsApp o correo\./ })).not.toBeChecked();
  });

  it('shows every error at once, focuses the first wrong field and sends nothing', async () => {
    const user = userEvent.setup();
    const { singleClassSignUp } = setup();

    await user.click(await screen.findByRole('button', { name: 'Inscribirme' }));

    expect(screen.getByText('Revisa estos 5 puntos para inscribirte.')).toBeInTheDocument();
    expect(screen.getByText('Escribe tu nombre.')).toBeInTheDocument();
    expect(screen.getByText('Escribe tu apellido.')).toBeInTheDocument();
    expect(screen.getByText('Escribe un WhatsApp o un correo.')).toBeInTheDocument();
    expect(screen.getByText('Acepta los términos y condiciones para inscribirte.')).toBeInTheDocument();
    expect(screen.getByText('Acepta el aviso de privacidad para inscribirte.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveFocus();
    expect(singleClassSignUp.signUpAsGuest).not.toHaveBeenCalled();
  });

  it('marks an email of the wrong shape', async () => {
    const user = userEvent.setup();
    setup();

    await fill(user, { phone: '', email: 'marcela.rojas@' });
    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(screen.getByText('Escribe un correo válido, por ejemplo nombre@correo.com.')).toBeInTheDocument();
    expect(screen.getByLabelText('WhatsApp')).toHaveFocus();
  });

  it('sends the form with the versions, the hidden field and the token, then shows how to pay', async () => {
    const user = userEvent.setup();
    const { singleClassSignUp } = setup();

    await fill(user, { email: 'marcela@example.test' });
    await user.click(screen.getByRole('checkbox', { name: /Quiero recibir novedades/ }));
    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(singleClassSignUp.signUpAsGuest).toHaveBeenCalledWith({
      classId: 'k1',
      firstName: 'Marcela',
      lastName: 'Rojas',
      phone: '+51 999 888 777',
      email: 'marcela@example.test',
      marketing: true,
      website: '',
      token: 'tok',
      privacyVersion: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      termsVersion: '2026-12-04',
    });
    expect(await screen.findByRole('heading', { level: 2, name: 'Inscripción enviada' })).toBeInTheDocument();
    expect(screen.getByText(/Recibimos tu inscripción al Taller de giros de salsa \(sábado 12 de diciembre, 19:00 a 21:00, S\/ 35\.00\)/)).toBeInTheDocument();
    expect(screen.getByText('Guarda estos pasos. Sin cuenta no podrás verlos otra vez.')).toBeInTheDocument();
    expect(screen.getByText('Monto: S/ 35.00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /WhatsApp \+51 960 507 583/ })).toHaveAttribute('href', 'https://wa.me/51960507583');
  });

  it('passes what a bot wrote in the hidden field on, for the function to drop', async () => {
    const user = userEvent.setup();
    const { singleClassSignUp } = setup();

    await fill(user);
    await user.type(document.querySelector('input[name="website"]'), 'http://spam.example');
    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(singleClassSignUp.signUpAsGuest.mock.calls[0][0].website).toBe('http://spam.example');
  });

  it.each([
    ['rate_limited', /Hay muchas inscripciones en este momento/],
    ['verification_failed', /No pudimos comprobar que eres una persona/],
    ['invalid', /No pudimos registrar la inscripción con los datos que escribiste/],
  ])('keeps the form and says what happened when the answer is %s', async (result, message) => {
    const user = userEvent.setup();
    setup({ signUp: { signUpAsGuest: vi.fn(async () => ok(result)) } });

    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Nombre')).toHaveValue('Marcela');
  });

  it('says it could not send when the request failed', async () => {
    const user = userEvent.setup();
    setup({ signUp: { signUpAsGuest: vi.fn(async () => ({ ok: false, code: 'NETWORK' })) } });

    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos enviar tu inscripción. Inténtalo de nuevo.');
  });

  it('shows the full state when the answer is full', async () => {
    const user = userEvent.setup();
    setup({ signUp: { signUpAsGuest: vi.fn(async () => ok('full')) } });

    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(await screen.findByText('Ya no quedan lugares')).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('says the class is gone when the answer is not_found', async () => {
    const user = userEvent.setup();
    setup({ signUp: { signUpAsGuest: vi.fn(async () => ok('not_found')) } });

    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(await screen.findByText('Esta clase ya no está disponible')).toBeInTheDocument();
  });
});

describe('SingleClass, the class itself', () => {
  it('shows the full state, without a form, when no place is left', async () => {
    setup({ offers: [{ ...OFFER, placesLeft: 0, places: 15 }] });

    expect(await screen.findByText('Ya no quedan lugares')).toBeInTheDocument();
    expect(screen.getByText(/Esta clase tiene sus 15 lugares ocupados/)).toBeInTheDocument();
    expect(screen.getByText('Clase suelta · Sábado 12 de diciembre de 2026 · 19:00 a 21:00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al horario' })).toHaveAttribute('href', '/schedules');
    expect(screen.queryByRole('button', { name: 'Inscribirme' })).not.toBeInTheDocument();
  });

  it('says the class is gone when the catalog does not list it', async () => {
    setup({ offers: [] });

    expect(await screen.findByText('Esta clase ya no está disponible')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Inscribirme' })).not.toBeInTheDocument();
  });

  it('says a cancelled class was cancelled and what happens with the payment, without a form', async () => {
    setup({
      offers: [],
      cancelled: [{
        id: 'k1', name: 'Taller de giros de salsa', date: '2026-12-12', start: '19:00', end: '21:00',
      }],
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Taller de giros de salsa' })).toBeInTheDocument();
    const panel = within(screen.getByRole('status'));
    expect(panel.getByText('Clase anulada')).toBeInTheDocument();
    expect(panel.getByRole('heading', { name: 'Esta clase se anuló' })).toBeInTheDocument();
    expect(panel.getByText(/^La clase del sábado 12 de diciembre/)).toHaveTextContent('La clase del sábado 12 de diciembre, de 19:00 a 21:00, no se va a dictar y ya no recibe inscripciones. Si ya pagaste, la academia acordará contigo qué hacer con tu pago. También puedes escribirnos por WhatsApp al +51 960 507 583.');
    expect(panel.getByRole('link', { name: '+51 960 507 583' })).toHaveAttribute('href', 'https://wa.me/51960507583');
    expect(panel.getByRole('link', { name: 'Volver al horario' })).toHaveAttribute('href', '/schedules');
    expect(screen.queryByRole('button', { name: 'Inscribirme' })).not.toBeInTheDocument();
  });

  it('says a postponed class changed its date, and still takes sign-ups', async () => {
    setup({
      offers: [{
        ...OFFER, date: '2026-12-19', start: '16:00', end: '18:00', movedFrom: { date: '2026-12-12', start: '19:00', end: '21:00' },
      }],
    });

    expect(await screen.findByText('Esta clase cambió de fecha')).toBeInTheDocument();
    expect(screen.getByText('Era el sábado 12 de diciembre, de 19:00 a 21:00. Ahora es el sábado 19 de diciembre, de 16:00 a 18:00. Si ya te inscribiste, tu inscripción y tu pago siguen valiendo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inscribirme' })).toBeInTheDocument();
  });

  it('says a postponed class changed its date also when it is full', async () => {
    setup({
      offers: [{
        ...OFFER, date: '2026-12-19', placesLeft: 0, movedFrom: { date: '2026-12-12', start: '19:00', end: '21:00' },
      }],
    });

    expect(await screen.findByText('Esta clase cambió de fecha')).toBeInTheDocument();
    expect(screen.getByText('Ya no quedan lugares')).toBeInTheDocument();
  });
});

describe('SingleClass, a signed-in person', () => {
  it('signs up as themselves with no box to tick, and the terms version', async () => {
    const user = userEvent.setup();
    const { singleClassSignUp } = setup({ session: MEMBER });

    expect(await screen.findByText('Te inscribes como Ana Quispe Mamani')).toBeInTheDocument();
    expect(screen.getByText('ana.quispe@example.test')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Inscribirme' }));

    expect(singleClassSignUp.signUpAsMember).toHaveBeenCalledWith({ classId: 'k1', termsVersion: '2026-12-04' });
    expect(singleClassSignUp.signUpAsGuest).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { level: 2, name: 'Inscripción enviada' })).toBeInTheDocument();
    expect(screen.getByText('La ves también en Mi cuenta.')).toBeInTheDocument();
  });

  it('offers to sign out when they are not that person', async () => {
    const user = userEvent.setup();
    const { signOut } = setup({ session: MEMBER });

    await user.click(await screen.findByRole('button', { name: 'cierra sesión' }));

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('shows the answer of a refused sign-up', async () => {
    const user = userEvent.setup();
    setup({
      session: MEMBER,
      signUp: { signUpAsMember: vi.fn(async () => ({ ok: false, code: 'FORBIDDEN' })) },
    });

    await user.click(await screen.findByRole('button', { name: 'Inscribirme' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Tu sesión terminó');
  });

  it('says so when that person already has a sign-up for the class', async () => {
    const user = userEvent.setup();
    setup({
      session: MEMBER,
      signUp: { signUpAsMember: vi.fn(async () => ({ ok: false, code: 'DUPLICATE' })) },
    });

    await user.click(await screen.findByRole('button', { name: 'Inscribirme' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya tienes una inscripción a esta clase: mírala en Mi cuenta. Si necesitas cambiarla, escríbenos por WhatsApp.');
  });
});
