import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SessionContext from '../../features/accounts/composition/SessionProvider';
import BackendContext from '../../shared/backend/BackendContext';
import Account from './Account';

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const SESSION_VALUE = {
  status: 'signed-in',
  session: { userId: 'user-1', email: 'ana@example.test' },
  profile: {
    id: 'user-1', fullName: 'Ana Perez', consentVersion: '2026-01-01', consentAt: '2026-10-01T10:00:00+00:00', isAdmin: false,
  },
  errorCode: null,
  start: vi.fn(async () => {}),
  refresh: vi.fn(async () => {}),
  signOut: vi.fn(async () => ok()),
};

const PERSON = {
  id: 'person-1',
  phone: null,
  dni: null,
  marketingGrantedAt: null,
  marketingGrantedBy: null,
  marketingWithdrawnAt: null,
  marketingGranted: false,
};

const FUTURE = '2999-01-01T00:00:00+00:00';
const PAST = '2020-01-01T00:00:00+00:00';

const subscription = (overrides = {}) => ({
  id: 'sub-1',
  personId: 'person-1',
  origin: 'package',
  packageId: 'pkg-1',
  packageName: 'Salsa + Bachata',
  source: 'web',
  status: 'pending',
  amount: 300,
  createdAt: '2026-11-20T15:00:00+00:00',
  decidedAt: null,
  rejectionReason: null,
  expiresAt: FUTURE,
  plans: [{
    id: 'pl-1', courseId: 'c-1', cycleId: 'cy-1', firstClass: null, classCount: null,
  }],
  payments: [],
  ...overrides,
});

function renderAccount({
  person = PERSON, subscriptions = [], periods = [], myPerson, mySubscriptions, membership, catalog,
  mySingleClasses,
} = {}) {
  const services = {
    auth: {},
    myPerson: myPerson ?? {
      get: vi.fn(async () => ok(person)),
      setPhone: vi.fn(async () => ok()),
      setMarketing: vi.fn(async () => ok()),
    },
    mySubscriptions: mySubscriptions ?? {
      list: vi.fn(async () => ok(subscriptions)),
      cancel: vi.fn(async () => ok()),
    },
    membership: membership ?? { listPeriods: vi.fn(async () => ok(periods)) },
    ...(catalog && { catalog }),
    ...(mySingleClasses && { mySingleClasses }),
  };
  render(
    <MemoryRouter initialEntries={['/account']}>
      <BackendContext.Provider value={{ enabled: true, services }}>
        <SessionContext.Provider value={SESSION_VALUE}>
          <Routes>
            <Route path="/account" element={<Account />} />
          </Routes>
        </SessionContext.Provider>
      </BackendContext.Provider>
    </MemoryRouter>,
  );
  return services;
}

// A person service whose first read gives `first` and the following ones `then`.
const personService = (first, then) => ({
  get: vi.fn().mockResolvedValueOnce(ok(first)).mockResolvedValue(ok(then)),
  setPhone: vi.fn(async () => ok()),
  setMarketing: vi.fn(async () => ok()),
});

const section = (name) => screen.findByRole('region', { name });

describe('Account: the new sections', () => {
  it('lays the sections out as the mockup does, each a card with its own heading', async () => {
    renderAccount();

    await section('Mis suscripciones');
    const regions = screen.getAllByRole('region');
    expect(regions.map((r) => within(r).getByRole('heading', { level: 2 }).textContent)).toEqual([
      'Mis suscripciones', 'Mis pagos', 'Membresía', 'Mis datos', 'Cambiar contraseña', 'Eliminar mi cuenta',
    ]);
    regions.forEach((r) => expect(r).toHaveClass('account__card'));
    // One column on a phone: the cards are plain grid items, none but the deletion is wide.
    expect(regions.map((r) => r.classList.contains('account__card--wide')))
      .toEqual([false, false, false, false, false, true]);
  });

  it('shows the reason of a rejected request, and no "Motivo" without one', async () => {
    renderAccount({
      subscriptions: [
        subscription({ id: 'sub-1', status: 'rejected', rejectionReason: 'El pago no llegó' }),
        subscription({ id: 'sub-2', status: 'rejected', rejectionReason: null }),
      ],
    });

    const items = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Motivo: El pago no llegó');
    expect(items[1]).not.toHaveTextContent('Motivo');
  });

  it('asks to renew a subscription in the words of a subscription, not a membership', async () => {
    renderAccount({ subscriptions: [subscription()] });

    expect(within(await section('Mis suscripciones'))
      .getByText('Si tu suscripción está por terminar o ya terminó, escríbenos por WhatsApp para renovarla.'))
      .toBeInTheDocument();
  });

  it('says since when a pending request is asked for', async () => {
    renderAccount({ subscriptions: [subscription()] });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('desde el 20 de noviembre');
  });

  describe('a member without a person', () => {
    it('says there is nothing yet in each section', async () => {
      const services = renderAccount({ person: null });

      const subs = await section('Mis suscripciones');
      expect(within(subs).getByText('Todavía no tienes suscripciones.')).toBeInTheDocument();
      expect(within(await section('Mis pagos')).getByText('Todavía no hay pagos registrados.'))
        .toBeInTheDocument();
      expect(within(await section('Membresía')).getByText('Sin pagos registrados'))
        .toBeInTheDocument();
      expect(within(await section('Mis datos')).queryByLabelText('Teléfono')).toBeNull();
      expect(within(await section('Mis datos')).getByText('Todavía no tienes datos de contacto.'))
        .toBeInTheDocument();
      expect(services.myPerson.get).toHaveBeenCalledWith('user-1');
      expect(services.mySubscriptions.list).not.toHaveBeenCalled();
    });
  });

  describe('Mis suscripciones', () => {
    it('shows each request with its state, origin and plan, newest first', async () => {
      const services = renderAccount({
        subscriptions: [
          subscription(),
          subscription({
            id: 'sub-2',
            status: 'confirmed',
            packageName: null,
            origin: 'course',
            plans: [{
              id: 'pl-2', courseId: 'c-2', cycleId: 'cy-2', firstClass: '2026-12-08', classCount: 4,
            }],
          }),
          subscription({ id: 'sub-3', status: 'rejected' }),
          subscription({ id: 'sub-4', status: 'pending', expiresAt: PAST }),
        ],
      });

      const subs = await section('Mis suscripciones');
      const items = await within(subs).findAllByRole('listitem');

      expect(services.mySubscriptions.list).toHaveBeenCalledWith('person-1');
      expect(items).toHaveLength(4);
      expect(items[0]).toHaveTextContent('Salsa + Bachata');
      expect(items[0]).toHaveTextContent('Pendiente');
      expect(items[0]).toHaveTextContent('Paquete · Completo');
      expect(items[0]).toHaveTextContent('La academia confirmará tu inscripción cuando registre tu pago.');
      expect(items[1]).toHaveTextContent('Confirmada');
      expect(items[1]).toHaveTextContent('Curso · Parcial · 4 clases');
      expect(items[2]).toHaveTextContent('Rechazada');
      expect(items[3]).toHaveTextContent('Vencida');
    });

    const CATALOG_ROWS = {
      genres: [{ id: 'g-1', name: 'Salsa' }],
      courses: [{ id: 'c-2', genre_id: 'g-1', level: 'Principiantes' }],
      courseCycles: [{ id: 'cy-2', course_id: 'c-2', starts_on: '2026-12-01' }],
    };
    const courseSubscription = () => subscription({
      status: 'confirmed',
      packageName: null,
      origin: 'course',
      plans: [{
        id: 'pl-2', courseId: 'c-2', cycleId: 'cy-2', firstClass: null, classCount: null,
      }],
      payments: [{
        id: 'pay-1', amount: 160, method: 'transfer', paidOn: '2026-11-30',
      }],
    });

    it('names a request and its payment from the catalog: the course, level and month', async () => {
      renderAccount({
        subscriptions: [courseSubscription()],
        catalog: { loadCatalog: vi.fn(async () => ok(CATALOG_ROWS)) },
      });

      const item = (await within(await section('Mis suscripciones')).findAllByRole('listitem'))[0];
      await waitFor(() => expect(item).toHaveTextContent('Salsa · Principiantes'));
      expect(item).toHaveTextContent('Curso · Completo · Diciembre de 2026');
      expect(await within(await section('Mis pagos')).findByText('Salsa · Principiantes, diciembre, completo'))
        .toBeInTheDocument();
    });

    it('names the month a cycle counts in when it starts in the last days of a month', async () => {
      const late = {
        ...CATALOG_ROWS,
        courseCycles: [{
          id: 'cy-2', course_id: 'c-2', starts_on: '2026-12-28', ends_on: '2027-01-31',
        }],
      };
      renderAccount({
        subscriptions: [courseSubscription()],
        catalog: { loadCatalog: vi.fn(async () => ok(late)) },
      });

      const item = (await within(await section('Mis suscripciones')).findAllByRole('listitem'))[0];
      await waitFor(() => expect(item).toHaveTextContent('Curso · Completo · Enero de 2027'));
    });

    it('keeps the plain words when the catalog cannot be read', async () => {
      renderAccount({
        subscriptions: [courseSubscription()],
        catalog: { loadCatalog: vi.fn(async () => fail('NETWORK')) },
      });

      const item = (await within(await section('Mis suscripciones')).findAllByRole('listitem'))[0];
      expect(item).toHaveTextContent('Curso · Completo');
      expect(item).not.toHaveTextContent('Principiantes');
      expect(item).not.toHaveTextContent('Diciembre');
    });

    it('offers "Anular solicitud" only on a pending request that has not expired', async () => {
      renderAccount({
        subscriptions: [
          subscription(),
          subscription({ id: 'sub-2', status: 'confirmed' }),
          subscription({ id: 'sub-3', expiresAt: PAST }),
        ],
      });

      const subs = await section('Mis suscripciones');
      await within(subs).findAllByRole('listitem');

      expect(within(subs).getAllByRole('button', { name: 'Anular solicitud' })).toHaveLength(1);
      expect(within(within(subs).getAllByRole('listitem')[0])
        .getByRole('button', { name: 'Anular solicitud' })).toBeInTheDocument();
    });

    it('asks first, and keeps the request when the member says no', async () => {
      const user = userEvent.setup();
      const services = renderAccount({ subscriptions: [subscription()] });

      await user.click(await screen.findByRole('button', { name: 'Anular solicitud' }));
      expect(screen.getByText('¿Anular esta solicitud? Podrás volver a pedirla cuando quieras.'))
        .toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'No, mantenerla' }));

      expect(services.mySubscriptions.cancel).not.toHaveBeenCalled();
      expect(screen.queryByText(/¿Anular esta solicitud/)).toBeNull();
    });

    it('moves the focus to the Mis suscripciones heading after a cancel', async () => {
      const user = userEvent.setup();
      renderAccount({ subscriptions: [subscription()] });

      await user.click(await screen.findByRole('button', { name: 'Anular solicitud' }));
      await user.click(screen.getByRole('button', { name: 'Sí, anular la solicitud' }));

      await waitFor(() => expect(screen.getByRole('heading', { name: 'Mis suscripciones' })).toHaveFocus());
    });

    it('cancels after the confirmation and reads the list again', async () => {
      const user = userEvent.setup();
      const services = renderAccount({ subscriptions: [subscription()] });
      services.mySubscriptions.list
        .mockResolvedValueOnce(ok([subscription()]))
        .mockResolvedValueOnce(ok([subscription({ status: 'cancelled' })]));

      await user.click(await screen.findByRole('button', { name: 'Anular solicitud' }));
      await user.click(screen.getByRole('button', { name: 'Sí, anular la solicitud' }));

      expect(services.mySubscriptions.cancel).toHaveBeenCalledWith('sub-1');
      expect(await screen.findByText('Anulada')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Anular solicitud' })).toBeNull();
    });

    it('tells the member the request expired when the cancel is refused as EXPIRED', async () => {
      const user = userEvent.setup();
      const services = renderAccount({ subscriptions: [subscription()] });
      services.mySubscriptions.cancel.mockResolvedValue(fail('EXPIRED'));

      await user.click(await screen.findByRole('button', { name: 'Anular solicitud' }));
      await user.click(screen.getByRole('button', { name: 'Sí, anular la solicitud' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('La solicitud ya venció.');
    });

    it('says so when the list cannot be read', async () => {
      renderAccount({
        mySubscriptions: { list: vi.fn(async () => fail('NETWORK')), cancel: vi.fn() },
      });

      const subs = await section('Mis suscripciones');
      expect(await within(subs).findByRole('alert')).toHaveTextContent('No pudimos cargar tus suscripciones.');
      expect(within(subs).queryByText('Todavía no tienes suscripciones.')).toBeNull();
    });
  });

  describe('Mis pagos', () => {
    it('lists the payments of every subscription with amount, method, date and what they paid', async () => {
      renderAccount({
        subscriptions: [
          subscription({
            id: 'sub-1',
            payments: [{
              id: 'p-1', amount: 300, method: 'transfer', paidOn: '2026-11-30',
            }],
          }),
          subscription({
            id: 'sub-2',
            origin: 'course',
            packageName: null,
            payments: [{
              id: 'p-2', amount: 80.5, method: 'cash', paidOn: '2026-10-02',
            }],
          }),
        ],
      });

      const pays = await section('Mis pagos');
      const items = await within(pays).findAllByRole('listitem');

      expect(items).toHaveLength(2);
      expect(items[0]).toHaveTextContent('S/ 300.00');
      expect(items[0]).toHaveTextContent('Transferencia · 30 de noviembre de 2026');
      expect(items[0]).toHaveTextContent('Salsa + Bachata');
      expect(items[1]).toHaveTextContent('S/ 80.50');
      expect(items[1]).toHaveTextContent('Efectivo · 2 de octubre de 2026');
    });

    it('says there are no payments when the subscriptions hold none', async () => {
      renderAccount({ subscriptions: [subscription()] });

      expect(await within(await section('Mis pagos')).findByText('Todavía no hay pagos registrados.'))
        .toBeInTheDocument();
    });
  });

  describe('Membresía', () => {
    it('shows the last due date and every period when the pass is over', async () => {
      const services = renderAccount({
        periods: [
          {
            id: 'a', memberId: 'user-1', startsOn: '2026-10-15', endsOn: '2026-11-15',
          },
          {
            id: 'b', memberId: 'user-1', startsOn: '2026-09-15', endsOn: '2026-10-14',
          },
        ],
      });

      const pase = await section('Membresía');
      const items = await within(pase).findAllByRole('listitem');

      expect(services.membership.listPeriods).toHaveBeenCalledWith('user-1');
      expect(within(pase).getByText('Inactivo')).toBeInTheDocument();
      expect(within(pase).getByText('Último vencimiento: 15 de noviembre de 2026')).toBeInTheDocument();
      expect(items[0]).toHaveTextContent('Del 15 de octubre de 2026 al 15 de noviembre de 2026');
      expect(items[1]).toHaveTextContent('Del 15 de setiembre de 2026 al 14 de octubre de 2026');
    });

    it('shows Activo with the date it is paid to when a period covers today', async () => {
      renderAccount({
        periods: [{
          id: 'a', memberId: 'user-1', startsOn: '2020-01-01', endsOn: '2999-01-01',
        }],
      });

      const pase = await section('Membresía');
      expect(await within(pase).findByText('Activo')).toBeInTheDocument();
      expect(within(pase).getByText('Pagado hasta 1 de enero de 2999')).toBeInTheDocument();
    });

    it('says there are no payments for a member who never paid', async () => {
      renderAccount({ periods: [] });

      const pase = await section('Membresía');
      expect(await within(pase).findByText('Sin pagos registrados')).toBeInTheDocument();
      expect(within(pase).getByText('Todavía no hay pagos registrados.')).toBeInTheDocument();
    });
  });

  describe('the phone', () => {
    it('saves what the member types and reads the person again', async () => {
      const user = userEvent.setup();
      const myPerson = personService(PERSON, { ...PERSON, phone: '+51987654321' });
      const services = renderAccount({ myPerson });

      await user.type(await screen.findByLabelText('Teléfono'), '987654321');
      await user.click(screen.getByRole('button', { name: 'Guardar teléfono' }));

      expect(services.myPerson.setPhone).toHaveBeenCalledWith('987654321');
      expect(await screen.findByDisplayValue('+51987654321')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Guardamos tu teléfono.');
    });

    it('removes it with a blank phone', async () => {
      const user = userEvent.setup();
      const services = renderAccount({ person: { ...PERSON, phone: '+51987654321' } });

      expect(await screen.findByDisplayValue('+51987654321')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Quitar teléfono' }));

      expect(services.myPerson.setPhone).toHaveBeenCalledWith('');
      expect(await screen.findByText('Quitamos tu teléfono.')).toBeInTheDocument();
    });

    it('explains an INVALID phone and keeps what was typed', async () => {
      const user = userEvent.setup();
      const services = renderAccount();
      services.myPerson.setPhone.mockResolvedValue(fail('INVALID'));

      await user.type(await screen.findByLabelText('Teléfono'), '12');
      await user.click(screen.getByRole('button', { name: 'Guardar teléfono' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Escribe un teléfono de Perú (+51) o con + y el código de tu país.',
      );
      expect(screen.getByLabelText('Teléfono')).toHaveValue('12');
      expect(screen.getByLabelText('Teléfono')).toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('the marketing box', () => {
    const TEXT = 'Quiero recibir novedades y promociones de la academia por WhatsApp o correo.';

    it('offers to authorize when the member never did, and grants', async () => {
      const user = userEvent.setup();
      const services = renderAccount();

      const datos = await section('Mis datos');
      expect(await within(datos).findByText(TEXT)).toBeInTheDocument();
      await user.click(within(datos).getByRole('button', { name: 'Autorizar' }));

      expect(services.myPerson.setMarketing).toHaveBeenCalledWith(true);
    });

    it('shows when it was accepted and withdraws with "Retirar"', async () => {
      const user = userEvent.setup();
      const granted = {
        ...PERSON, marketingGranted: true, marketingGrantedAt: '2026-09-15T15:00:00+00:00', marketingGrantedBy: 'self',
      };
      const services = renderAccount({
        myPerson: personService(granted, {
          ...PERSON, marketingGrantedAt: granted.marketingGrantedAt, marketingWithdrawnAt: '2026-12-02T15:00:00+00:00',
        }),
      });

      expect(await screen.findByText('Lo aceptaste el 15 de setiembre de 2026.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Retirar' }));

      expect(services.myPerson.setMarketing).toHaveBeenCalledWith(false);
      expect(await screen.findByText('Retiraste tu autorización. Ya no recibirás novedades ni promociones.'))
        .toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Autorizar de nuevo' })).toBeInTheDocument();
    });

    it('shows an alert when the change fails', async () => {
      const user = userEvent.setup();
      const services = renderAccount();
      services.myPerson.setMarketing.mockResolvedValue(fail('NETWORK'));

      await user.click(await screen.findByRole('button', { name: 'Autorizar' }));

      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión.'));
    });
  });

  describe('the attendance of a confirmed course plan', () => {
    const CATALOG = {
      genres: [{ id: 'g-1', name: 'Salsa' }],
      courses: [{
        id: 'c-1', genre_id: 'g-1', level: 'Principiantes', starts_on: '2025-03-01', ends_on: null,
      }],
      courseCycles: [
        {
          id: 'cy-past', course_id: 'c-1', starts_on: '2025-03-01', ends_on: '2025-03-31',
        },
        {
          id: 'cy-future', course_id: 'c-1', starts_on: '2999-01-01', ends_on: '2999-01-31',
        },
      ],
      cycleSlots: ['cy-past', 'cy-future'].map((cycleId) => ({
        id: `s-${cycleId}`, cycle_id: cycleId, weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
      })),
      holidays: [],
      classCancellations: [],
    };
    const confirmed = (id, plan) => subscription({
      id, status: 'confirmed', packageName: null, origin: 'course', plans: [{ id: `pl-${id}`, courseId: 'c-1', ...plan }],
    });
    // Mondays of March 2025: 3, 10, 17, 24, 31. A partial plan of four takes the first.
    const PARTIAL = { cycleId: 'cy-past', firstClass: '2025-03-03', classCount: 4 };
    const FULL = { cycleId: 'cy-past', firstClass: null, classCount: null };
    const renderWith = ({ subscriptions, data, catalog = CATALOG }) => {
      const forPlans = vi.fn(async () => ok(data));
      const services = {
        auth: {},
        myPerson: { get: vi.fn(async () => ok(PERSON)) },
        mySubscriptions: { list: vi.fn(async () => ok(subscriptions)), cancel: vi.fn() },
        membership: { listPeriods: vi.fn(async () => ok([])) },
        catalog: { loadCatalog: vi.fn(async () => ok(catalog)) },
        courseAttendance: { forPlans },
      };
      render(
        <MemoryRouter initialEntries={['/account']}>
          <BackendContext.Provider value={{ enabled: true, services }}>
            <SessionContext.Provider value={SESSION_VALUE}>
              <Routes><Route path="/account" element={<Account />} /></Routes>
            </SessionContext.Provider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );
      return services;
    };

    // odd/tasks/cancellation-agreements T5, D5: a refund agreement is a line of Mis pagos; the
    // member reads it with their own plans' agreements.
    it('adds a "Devolución" line to Mis pagos for a refund agreement of the member\'s plans', async () => {
      renderWith({
        subscriptions: [{
          ...confirmed('a', FULL),
          payments: [{
            id: 'p-1', amount: 100, method: 'cash', paidOn: '2025-03-01',
          }],
        }],
        data: {
          absences: [],
          makeups: [],
          agreements: [
            {
              planId: 'pl-a', cancellationId: 'k-1', kind: 'refund', amount: 20, method: 'qr', refundedOn: '2025-03-12',
            },
            {
              planId: 'pl-a', cancellationId: 'k-2', kind: 'discount', amount: 10, method: null, refundedOn: null,
            },
          ],
        },
      });

      const pays = await section('Mis pagos');
      await waitFor(() => expect(within(pays).getAllByRole('listitem')).toHaveLength(2));
      const [refund, paid] = within(pays).getAllByRole('listitem');
      expect(refund).toHaveTextContent('Devolución');
      expect(refund).toHaveTextContent('S/ 20.00');
      expect(refund).toHaveTextContent('QR · 12 de marzo de 2025');
      expect(paid).toHaveTextContent('S/ 100.00');
      expect(paid).not.toHaveTextContent('Devolución');
    });

    it('shows each class with its state, where an absence was recovered and the make-ups used', async () => {
      const services = renderWith({
        subscriptions: [confirmed('a', PARTIAL), confirmed('b', { ...FULL, cycleId: 'cy-future' })],
        data: {
          absences: [
            { planId: 'pl-a', classDate: '2025-03-10', startsAt: '19:00' },
            { planId: 'pl-a', classDate: '2025-03-17', startsAt: '19:00' },
          ],
          makeups: [{
            id: 'u-1', planId: 'pl-a', missedDate: '2025-03-10', missedStartsAt: '19:00', makeupDate: '2025-03-31', makeupStartsAt: '19:00',
          }],
        },
      });

      const groups = await screen.findAllByRole('group', { name: 'Mis clases · Salsa · Principiantes · lunes, 19:00' });
      const [partial, future] = groups;
      const rows = within(partial).getAllByRole('listitem').map((r) => r.textContent);
      expect(rows).toEqual([
        'Lun 3 de marzoAsistió',
        'Lun 10 de marzoFalta · recuperada el 31 de marzo',
        'Lun 17 de marzoFalta',
        'Lun 24 de marzoAsistió',
      ]);
      expect(within(partial).getByText('Recuperaciones: 1 de 2 usadas')).toBeInTheDocument();
      expect(within(future).getAllByText('Inscrito').length).toBeGreaterThan(0);
      expect(services.courseAttendance.forPlans).toHaveBeenCalledWith(['pl-a', 'pl-b']);
      expect(services.catalog.loadCatalog).toHaveBeenCalledTimes(1);
    });

    // odd/tasks/cancellation-agreements S4, S6 D1: the academy cancels Mon 10 March; the plan of
    // four has one class of room in the cycle (five Mondays), so it ends on the 31st instead.
    describe('a class the academy cancelled', () => {
      const cancelled = {
        ...CATALOG,
        classCancellations: [{
          id: 'cx-10', course_id: 'c-1', date: '2025-03-10', starts_at: '19:00:00',
        }],
      };
      const rowsOf = async () => {
        const group = await screen.findByRole('group', { name: 'Mis clases · Salsa · Principiantes · lunes, 19:00' });
        return within(group).getAllByRole('listitem').map((r) => r.textContent);
      };

      it('moves a partial plan one class later when there is no agreement', async () => {
        renderWith({
          subscriptions: [confirmed('a', PARTIAL)],
          data: { absences: [], makeups: [], agreements: [] },
          catalog: cancelled,
        });

        expect(await rowsOf()).toEqual([
          'Lun 3 de marzoAsistió', 'Lun 17 de marzoAsistió', 'Lun 24 de marzoAsistió', 'Lun 31 de marzoAsistió',
        ]);
      });

      it('keeps the cancelled class in the plan when the plan has an agreement for it', async () => {
        renderWith({
          subscriptions: [confirmed('a', PARTIAL)],
          data: { absences: [], makeups: [], agreements: [{ planId: 'pl-a', cancellationId: 'cx-10', kind: 'refund' }] },
          catalog: cancelled,
        });

        expect(await rowsOf()).toEqual([
          'Lun 3 de marzoAsistió', 'Lun 10 de marzoCancelada', 'Lun 17 de marzoAsistió', 'Lun 24 de marzoAsistió',
        ]);
      });
    });

    it('shows no make-up usage for a full plan', async () => {
      renderWith({
        subscriptions: [confirmed('a', FULL)],
        data: { absences: [{ planId: 'pl-a', classDate: '2025-03-10', startsAt: '19:00' }], makeups: [] },
      });

      const group = await screen.findByRole('group', { name: 'Mis clases · Salsa · Principiantes · lunes, 19:00' });
      expect(within(group).getAllByRole('listitem')).toHaveLength(5);
      expect(within(group).getByText('Falta')).toBeInTheDocument();
      expect(group).not.toHaveTextContent('Recuperaciones');
      expect(within(group).getByText('Solo la academia registra la asistencia.')).toBeInTheDocument();
    });
  });
});

describe('Account: single-class sign-ups', () => {
  const SIGNUP = {
    subscriptionId: 'sub-single',
    classId: 'cl-1',
    name: 'Bachata: clase abierta',
    day: '2026-12-20',
    startsAt: '10:00',
    endsAt: '12:00',
    teacherName: 'Diego Alarcón Peña',
    status: 'confirmed',
    amount: 30,
    expiresAt: FUTURE,
    cancelled: false,
    movedFrom: null,
    paid: 30,
    agreement: null,
  };
  const REFUND = {
    kind: 'refund', amount: 30, method: 'transfer', refundedOn: '2026-12-08',
  };
  const singleSubscription = (overrides = {}) => subscription({
    id: 'sub-single',
    origin: 'single',
    packageId: null,
    packageName: null,
    status: 'confirmed',
    amount: 30,
    plans: [],
    payments: [{
      id: 'pay-1', amount: 30, method: 'cash', paidOn: '2026-12-03',
    }],
    ...overrides,
  });
  const singles = (signups) => ({ listSignups: vi.fn(async () => ok(signups)) });

  it('shows the class, its state, when, who teaches it and the price, as the mockup does', async () => {
    renderAccount({
      subscriptions: [singleSubscription()],
      mySingleClasses: singles([SIGNUP]),
    });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('Bachata: clase abierta');
    expect(item).toHaveTextContent('Confirmada');
    expect(item).toHaveTextContent('Clase suelta · domingo 20 de diciembre · 10:00 a 12:00');
    expect(item).toHaveTextContent('Diego Alarcón Peña · S/ 30.00');
  });

  it('draws the sign-up once, and the payment of it in Mis pagos under the class name', async () => {
    renderAccount({
      subscriptions: [singleSubscription()],
      mySingleClasses: singles([SIGNUP]),
    });

    const subs = await section('Mis suscripciones');
    await within(subs).findByText('Bachata: clase abierta');
    expect(within(subs).getAllByRole('listitem')).toHaveLength(1);
    const [payment] = within(await section('Mis pagos')).getAllByRole('listitem');
    expect(payment).toHaveTextContent('S/ 30.00');
    expect(payment).toHaveTextContent('Efectivo · 3 de diciembre de 2026');
    expect(payment).toHaveTextContent('Bachata: clase abierta, clase suelta');
  });

  it('says a class changed its date and the sign-up still counts', async () => {
    renderAccount({
      subscriptions: [singleSubscription()],
      mySingleClasses: singles([{
        ...SIGNUP, day: '2026-12-27', movedFrom: { day: '2026-12-20', startsAt: '10:00', endsAt: '12:00' },
      }]),
    });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('Confirmada');
    expect(item).toHaveTextContent('Clase suelta · domingo 27 de diciembre · 10:00 a 12:00');
    expect(item).toHaveTextContent('Cambió de fecha: era el domingo 20 de diciembre, de 10:00 a 12:00. Tu inscripción sigue valiendo.');
  });

  it('does not say that a sign-up which expired still counts', async () => {
    renderAccount({
      mySingleClasses: singles([{
        ...SIGNUP, status: 'pending', expiresAt: PAST, movedFrom: { day: '2026-12-13', startsAt: '10:00', endsAt: '12:00' },
      }]),
    });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('Vencida');
    expect(item).not.toHaveTextContent('sigue valiendo');
  });

  it('says what was agreed with who does not go to the new date', async () => {
    renderAccount({
      subscriptions: [singleSubscription()],
      mySingleClasses: singles([{
        ...SIGNUP,
        day: '2026-12-27',
        movedFrom: { day: '2026-12-20', startsAt: '10:00', endsAt: '12:00' },
        agreement: {
          kind: 'discount', amount: 30, method: null, refundedOn: null,
        },
      }]),
    });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('No vas');
    expect(item).not.toHaveTextContent('Confirmada');
    expect(item).toHaveTextContent('Cambió de fecha: era el domingo 20 de diciembre, de 10:00 a 12:00. Acuerdo: descuento de S/ 30.00 en tu próximo pago.');
  });

  it.each([
    ['a refund', { agreement: REFUND }, 'La clase se anuló. Acuerdo: devolución de S/ 30.00 por transferencia, el 8 de diciembre de 2026.'],
    ['another class', { agreement: { ...REFUND, kind: 'makeup' } }, 'La clase se anuló. Acuerdo: vas a otra clase, sin costo.'],
    ['classes at no cost', { agreement: { ...REFUND, kind: 'compensation' } }, 'La clase se anuló. Acuerdo: clases sin costo.'],
    ['paid, with nothing agreed yet', {}, 'La clase se anuló. La academia acordará contigo qué hacer con tu pago.'],
    ['not paid', { paid: 0, status: 'pending' }, 'La clase se anuló. No pagaste esta inscripción, así que no tienes nada pendiente.'],
  ])('says a class was cancelled: %s', async (_, extra, text) => {
    renderAccount({
      subscriptions: [singleSubscription({ status: extra.status ?? 'confirmed' })],
      mySingleClasses: singles([{ ...SIGNUP, cancelled: true, ...extra }]),
    });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('Clase anulada');
    expect(item).not.toHaveTextContent('Confirmada');
    expect(item).not.toHaveTextContent('La academia confirmará tu inscripción');
    expect(item).toHaveTextContent('Clase suelta · era el domingo 20 de diciembre · 10:00 a 12:00');
    expect(item).toHaveTextContent(text);
  });

  it('lists the refund of a single class among the payments', async () => {
    renderAccount({
      subscriptions: [singleSubscription()],
      mySingleClasses: singles([{ ...SIGNUP, cancelled: true, agreement: REFUND }]),
    });

    const [refund, payment] = await within(await section('Mis pagos')).findAllByRole('listitem');
    expect(refund).toHaveTextContent('Transferencia · 8 de diciembre de 2026');
    expect(refund).toHaveTextContent('Devolución · Bachata: clase abierta, clase suelta');
    expect(payment).toHaveTextContent('Efectivo · 3 de diciembre de 2026');
  });

  it('says a pending one waits for the academy to register the payment', async () => {
    renderAccount({
      subscriptions: [singleSubscription({ status: 'pending', payments: [] })],
      mySingleClasses: singles([{ ...SIGNUP, status: 'pending' }]),
    });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('Pendiente');
    expect(item).toHaveTextContent('La academia confirmará tu inscripción cuando registre tu pago.');
  });

  it('shows a pending sign-up whose class ended as expired', async () => {
    renderAccount({
      subscriptions: [singleSubscription({ status: 'pending', payments: [] })],
      mySingleClasses: singles([{ ...SIGNUP, status: 'pending', expiresAt: PAST }]),
    });

    const [item] = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(item).toHaveTextContent('Vencida');
  });

  it('keeps the other requests as they were next to the single class', async () => {
    renderAccount({
      subscriptions: [subscription(), singleSubscription()],
      mySingleClasses: singles([SIGNUP]),
    });

    const items = await within(await section('Mis suscripciones')).findAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Salsa + Bachata');
    expect(items[1]).toHaveTextContent('Bachata: clase abierta');
  });

  it('says there is nothing yet when the member has no sign-ups at all', async () => {
    renderAccount({ mySingleClasses: singles([]) });

    expect(await within(await section('Mis suscripciones')).findByText('Todavía no tienes suscripciones.'))
      .toBeInTheDocument();
  });

  it('says the sign-ups could not be loaded, with the other requests still shown', async () => {
    renderAccount({
      subscriptions: [subscription()],
      mySingleClasses: { listSignups: vi.fn(async () => fail('NETWORK')) },
    });

    const subs = await section('Mis suscripciones');
    expect(await within(subs).findByRole('alert')).toHaveTextContent('No pudimos cargar tus suscripciones.');
    expect(within(subs).getAllByRole('listitem')).toHaveLength(1);
  });
});
