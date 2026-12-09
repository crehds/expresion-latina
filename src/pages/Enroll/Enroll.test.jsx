import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import SessionContext from '../../features/accounts/composition/SessionProvider';
import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import {
  AFTER_BACHATA_STARTED, BEFORE, packages, rows,
} from '../../features/subscriptions/ui/public/offersFixture.testutil';
import BackendContext from '../../shared/backend/BackendContext';
import Enroll from './Enroll';

const ok = (data) => ({ ok: true, data });
const SIGNED_IN = { status: 'signed-in', session: { userId: 'u1' }, profile: { id: 'u1' } };
const SIGNED_OUT = { status: 'signed-out', session: null, profile: null };
const CONTENT = {
  status: 'ready',
  retry: () => {},
  studio: { whatsapp: '+51 960 507 583' },
  whatsappLink: 'https://wa.me/51960507583',
};

// The login page, showing where it was told to come back to after signing in.
function LoginProbe() {
  const { state } = useLocation();
  return (
    <>
      <p>login</p>
      <p>{`back to ${state?.from ?? 'nowhere'}`}</p>
    </>
  );
}

function setup({
  session = SIGNED_IN, now = BEFORE, subscriptions = {}, path = '/enroll', loadCatalog = undefined,
} = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  const mySubscriptions = {
    listPackages: vi.fn(async () => ok(packages)),
    requestCourse: vi.fn(async () => ok({ id: 's1' })),
    requestPackage: vi.fn(async () => ok({ id: 's2' })),
    ...subscriptions,
  };
  const catalog = { loadCatalog: loadCatalog ?? vi.fn(async () => ok(rows)) };
  const services = { catalog, mySubscriptions };
  const start = vi.fn(async () => {});
  const backend = { enabled: true, services };
  const sessionValue = { ...session, start };
  function Wrapper({ children }) {
    return (
      <MemoryRouter initialEntries={[path]}>
        <BackendContext.Provider value={backend}>
          <ContentContext.Provider value={CONTENT}>
            <SessionContext.Provider value={sessionValue}>
              <Routes>
                <Route path="/enroll" element={children} />
                <Route path="/account" element={<p>mi cuenta</p>} />
                <Route path="/login" element={<LoginProbe />} />
              </Routes>
            </SessionContext.Provider>
          </ContentContext.Provider>
        </BackendContext.Provider>
      </MemoryRouter>
    );
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  render(<Enroll />, { wrapper: Wrapper });
  return { mySubscriptions, services, start };
}

afterEach(() => vi.useRealTimers());

// A sentence with a link in it is split across elements: match the paragraph's own text.
const sentence = (pattern) => screen.getByText((_, el) => el.tagName === 'P' && pattern.test(el.textContent));
const cycle = async () => within(await screen.findByRole('region', { name: '2. Ciclo completo' }));
const choice = () => screen.findByRole('group', { name: '1. ¿Qué quieres tomar?' });

describe('a course whose current cycle has not started', () => {
  it('offers the full cycle with its classes and price, and sends the request', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { mySubscriptions } = setup({ path: '/enroll?course=c-salsa' });

    const step = await cycle();
    expect(step.getByText('Ciclo de diciembre de 2026')).toBeInTheDocument();
    expect(step.getByText('8 clases')).toBeInTheDocument();
    expect(step.getByText('S/ 160.00')).toBeInTheDocument();
    expect(screen.getByText('El miércoles 9 de diciembre es feriado: no hay clase.')).toBeInTheDocument();
    expect(screen.queryByText(/Este ciclo ya empezó/)).not.toBeInTheDocument();
    expect(sentence(/¿Quieres menos clases\? Escríbenos por WhatsApp/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));

    expect(mySubscriptions.requestCourse).toHaveBeenCalledWith('c-salsa');
    expect(await screen.findByRole('heading', { name: 'Solicitud enviada' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recibimos tu solicitud' })).toHaveFocus();
    expect(screen.getByText('3. La academia confirma tu pago')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Mi cuenta' })).toHaveAttribute('href', '/account');
  });
});

describe('the started-cycle rule', () => {
  it('offers January, with the WhatsApp line, once Bachata December started on Tuesday 1 at 19:00', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { mySubscriptions } = setup({ now: AFTER_BACHATA_STARTED, path: '/enroll?course=c-bachata' });

    expect((await cycle()).getByText('Ciclo de enero de 2027')).toBeInTheDocument();
    expect(sentence(/Este ciclo ya empezó: escríbenos por WhatsApp.* para sumarte a las clases que quedan/))
      .toBeInTheDocument();
    screen.getAllByRole('link', { name: /WhatsApp/ })
      .forEach((link) => expect(link).toHaveAttribute('href', 'https://wa.me/51960507583'));

    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(mySubscriptions.requestCourse).toHaveBeenCalledWith('c-bachata');
  });
});

describe('a package', () => {
  it('is chosen with ?package=, shows its courses and price, and is requested by id', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { mySubscriptions } = setup({ path: '/enroll?package=pk-sb' });

    expect(await screen.findByText('Fechas de Salsa · Principiantes (8 clases)')).toBeInTheDocument();
    expect(screen.getByText('Fechas de Bachata · Intermedio (10 clases)')).toBeInTheDocument();
    expect(screen.getByText('18 clases en total')).toBeInTheDocument();
    expect(screen.getAllByText('S/ 300.00').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(mySubscriptions.requestPackage).toHaveBeenCalledWith('pk-sb');
  });

  it('is reached from the choice: "Un paquete" lists it', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setup();
    const group = await choice();
    await user.click(within(group).getByRole('radio', { name: 'Un paquete' }));
    expect(within(group).getByRole('radio', { name: /Salsa \+ Bachata/ })).toBeChecked();
  });
});

describe('a visitor', () => {
  it('keeps the choice and is asked to sign in or create an account, with no send button', async () => {
    setup({ session: SIGNED_OUT, path: '/enroll?course=c-salsa' });

    expect(await screen.findByText('Para inscribirte necesitas una cuenta')).toBeInTheDocument();
    expect(screen.getByText('Lo que elegiste')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Crear una cuenta' })).toHaveAttribute('href', '/login?vista=registro');
    expect(screen.queryByRole('button', { name: 'Enviar solicitud' })).not.toBeInTheDocument();
    expect(screen.getByText(/Al volver, elige de nuevo/)).toBeInTheDocument();
    expect(screen.queryByText(/se queda aquí/)).not.toBeInTheDocument();
  });

  it.each(['Ingresar', 'Crear una cuenta'])('"%s" tells the login page to come back to this choice', async (name) => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setup({ session: SIGNED_OUT, path: '/enroll?course=c-salsa' });

    await user.click(await screen.findByRole('link', { name }));

    expect(await screen.findByText('back to /enroll?course=c-salsa')).toBeInTheDocument();
  });

  it('links back to all the classes', async () => {
    setup({ session: SIGNED_OUT, path: '/enroll?course=c-salsa' });

    expect(await screen.findByRole('link', { name: /Todas las clases/ })).toHaveAttribute('href', '/dances');
  });
});

describe('what each error code says', () => {
  const cases = [
    ['DUPLICATE', /Ya tienes una solicitud o una inscripción en este ciclo/],
    ['INVALID', /Este ciclo todavía no tiene precio/],
    ['FORBIDDEN', /Tu sesión terminó/],
    ['NETWORK', /No pudimos enviar tu solicitud/],
  ];

  it.each(cases)('%s', async (code, message) => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setup({
      path: '/enroll?course=c-salsa',
      subscriptions: { requestCourse: vi.fn(async () => ({ ok: false, code })) },
    });
    await user.click(await screen.findByRole('button', { name: 'Enviar solicitud' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText('Recibimos tu solicitud')).not.toBeInTheDocument();
  });

  it('NOT_FOUND: says the offer changed and reads the offers again', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { services } = setup({
      path: '/enroll?course=c-salsa',
      subscriptions: { requestCourse: vi.fn(async () => ({ ok: false, code: 'NOT_FOUND' })) },
    });
    await user.click(await screen.findByRole('button', { name: 'Enviar solicitud' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/la oferta cambió/);
    await waitFor(() => expect(services.catalog.loadCatalog).toHaveBeenCalledTimes(2));
  });
});

it('says it could not load the offers, and reads them again on "Reintentar"', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const loadCatalog = vi.fn()
    .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
    .mockResolvedValue(ok(rows));
  setup({ path: '/enroll?course=c-salsa', loadCatalog });

  expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar las clases');
  await user.click(screen.getByRole('button', { name: 'Reintentar' }));

  expect((await cycle()).getByText('Ciclo de diciembre de 2026')).toBeInTheDocument();
});

it('starts the session on mount, like Mi cuenta', async () => {
  const { start } = setup({ session: SIGNED_OUT });
  await screen.findByText('Para inscribirte necesitas una cuenta');
  expect(start).toHaveBeenCalled();
});

describe('the phone layout', () => {
  const css = readFileSync(join(__dirname, 'css/enroll.css'), 'utf8');

  it('is one column by default and two only from 768px', () => {
    const [phone, wide] = css.split('@media (min-width: 768px)');
    expect(phone).toMatch(/\.enroll__layout \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
    expect(wide).toMatch(/\.enroll__layout \{[^}]*grid-template-columns: minmax\(0, 1\.8fr\) minmax\(0, 1fr\)/);
  });

  it('keeps the touch targets at 44px or more', () => {
    expect(css).toMatch(/\.enroll__option \{[^}]*/);
    expect(css).toMatch(/min-height: 4\.4rem/);
  });
});
