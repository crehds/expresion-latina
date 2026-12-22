import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import { CATALOG, catalogServices } from '../../features/subscriptions/ui/planFixtures.testutil';
import AdminPersonDetail from './AdminPersonDetail';

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const ROSA = {
  id: 'p-1',
  accountId: 'a-1',
  fullName: 'Rosa Huamán Torres',
  email: 'rosa@example.com',
  phone: '999 111 222',
  dni: '12345678',
  marketingGranted: true,
  paidUntil: '2026-11-15',
  isActive: false,
};
const BRUNO = {
  ...ROSA, id: 'p-2', accountId: null, fullName: 'Bruno Díaz', email: 'bruno@example.com', paidUntil: null,
};

const plan = (id, courseId, cycleId, firstClass = null, classCount = null) => ({
  id, courseId, cycleId, firstClass, classCount,
});
const payment = (id, amount, method, paidOn) => ({
  id, amount, method, paidOn,
});
const subscription = (id, extra) => ({
  id,
  personId: 'p-1',
  origin: 'course',
  packageId: null,
  packageName: null,
  source: 'admin',
  status: 'confirmed',
  amount: 0,
  createdAt: '2026-12-01T15:00:00Z',
  decidedAt: null,
  rejectionReason: null,
  expiresAt: null,
  plans: [],
  payments: [],
  ...extra,
});

const SUBSCRIPTIONS = [
  subscription('s-1', {
    amount: 80, plans: [plan('l-1', 'c-1', 'y-1', '2026-12-02', 4)], payments: [payment('m-1', 80, 'cash', '2026-12-01')],
  }),
  subscription('s-2', {
    origin: 'package',
    packageId: 'k-1',
    packageName: 'Salsa + Bachata',
    amount: 300,
    plans: [plan('l-2', 'c-1', 'y-1'), plan('l-3', 'c-2', 'y-2')],
    payments: [payment('m-2', 100, 'transfer', '2026-11-30')],
  }),
  subscription('s-3', {
    origin: 'package',
    packageName: 'Pendiente web',
    source: 'web',
    status: 'pending',
    amount: 300,
    expiresAt: '2026-12-31T15:00:00Z',
    plans: [plan('l-4', 'c-1', 'y-1')],
  }),
  subscription('s-4', {
    origin: 'package', packageName: 'Vencida web', status: 'pending', source: 'web', amount: 300, expiresAt: '2026-11-30T15:00:00Z', plans: [plan('l-5', 'c-2', 'y-2')],
  }),
  subscription('s-5', { origin: 'custom', status: 'rejected', plans: [plan('l-6', 'c-1', 'y-1')] }),
  subscription('s-6', { status: 'cancelled', plans: [plan('l-7', 'c-2', 'y-2')] }),
  subscription('s-7', {
    amount: 160, plans: [plan('l-8', 'c-1', 'y-1')], payments: [payment('m-3', 200, 'qr', '2026-12-01')],
  }),
];
const PACKAGES = [{
  id: 'k-1', name: 'Salsa + Bachata', monthlyPrice: 300, courseIds: ['c-1', 'c-2'],
}];
const PERIODS = [{
  id: 'q-1', memberId: 'a-1', startsOn: '2026-10-15', endsOn: '2026-11-15',
}];

function ListStub() {
  const { state } = useLocation();
  return (
    <>
      <p>Lista de personas</p>
      <p data-testid="list-state">{JSON.stringify(state?.back ?? null)}</p>
    </>
  );
}

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{`${pathname}${search}`}</p>;
}

function setup({
  path = '/admin/people/p-1', person = ROSA, subscriptions = SUBSCRIPTIONS, overrides = {}, courseAttendance = null, cancelledAll = false, periods = PERIODS,
  bar = null, agreements = [], cancellations = null,
} = {}) {
  const subscriptionsAdmin = {
    listDetails: vi.fn(async () => ok(subscriptions)),
    listPackages: vi.fn(async () => ok(PACKAGES)),
    create: vi.fn(async () => ok({ id: 'new' })),
    recordPayment: vi.fn(async () => ok({ id: 'pay' })),
    ...overrides,
  };
  const peopleAdmin = { get: vi.fn(async () => (person ? ok(person) : fail('NOT_FOUND'))) };
  const membership = {
    listPeriods: vi.fn(async () => ok(periods)),
    createPeriod: vi.fn(async () => ok()),
    updatePeriod: vi.fn(async () => ok()),
    deletePeriod: vi.fn(async () => ok()),
  };
  const services = {
    ...catalogServices(),
    subscriptionsAdmin,
    peopleAdmin,
    membership,
    ...(courseAttendance && { courseAttendance }),
  };
  services.coursesAdmin.listAgreements = vi.fn(async () => ok(agreements));
  services.coursesAdmin.useDiscount = vi.fn(async () => ok());
  if (cancellations) {
    services.catalog.loadCatalog = vi.fn(async () => ok({
      ...CATALOG, classCancellations: cancellations,
    }));
  }
  if (cancelledAll) {
    // Every class a make-up could take is cancelled.
    const cancelled = ['2026-12-21', '2026-12-23', '2026-12-28', '2026-12-30']
      .map((date) => ({ course_id: 'c-1', date, starts_at: '19:00:00' }));
    services.catalog.loadCatalog = vi.fn(async () => ok({
      ...CATALOG, classCancellations: cancelled,
    }));
  }
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={[path]}>
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/people/:personId" element={<AdminPersonDetail />} />
            <Route path="/admin/people" element={<ListStub />} />
            <Route path="/admin/people/:personId/merge" element={<p>Unir personas</p>} />
          </Routes>
        </AdminBarContext.Provider>
        <Where />
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return {
    subscriptionsAdmin, peopleAdmin, membership, services, user: userEvent.setup(),
  };
}

const rowOf = (text) => screen.getAllByRole('row').find((r) => within(r).queryByText(text));
const where = () => screen.getByTestId('where').textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-02T15:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('AdminPersonDetail: where "Volver" goes', () => {
  const entry = (back) => ({ pathname: '/admin/people/p-1', state: { back } });

  it.each([
    ['la clase', { to: '/admin/attendance/class/c-1/2026-12-07/19:00', label: 'Volver a la clase' }],
    ['asistencia', { to: '/admin/attendance?open=2026-12-07', label: 'Volver a asistencia' }],
    ['inscripciones', { to: '/admin/subscriptions?status=pending', label: 'Volver a inscripciones' }],
  ])('returns to %s, the page the user came from', async (_name, back) => {
    setup({ path: entry(back) });

    expect(await screen.findByRole('link', { name: back.label })).toHaveAttribute('href', back.to);
    expect(screen.queryByRole('link', { name: 'Volver a personas' })).not.toBeInTheDocument();
  });

  it('keeps the origin after switching tabs', async () => {
    const back = { to: '/admin/attendance/class/c-1/2026-12-07/19:00', label: 'Volver a la clase' };
    const { user } = setup({ path: entry(back) });

    await user.click(await screen.findByRole('tab', { name: 'Pagos' }));

    expect(await screen.findByRole('link', { name: back.label })).toHaveAttribute('href', back.to);
  });

  it('returns to the people list with no state', async () => {
    setup();

    expect(await screen.findByRole('link', { name: 'Volver a personas' }))
      .toHaveAttribute('href', '/admin/people');
  });

  it('keeps the origin while the file is missing', async () => {
    setup({ person: null, path: entry({ to: '/admin/people?q=ana', label: 'Volver a personas' }) });

    expect(await screen.findByRole('link', { name: 'Volver a personas' }))
      .toHaveAttribute('href', '/admin/people?q=ana');
  });

  it('refuses an external target', async () => {
    setup({ path: entry({ to: 'https://evil.example', label: 'Fuera' }) });

    expect(await screen.findByRole('link', { name: 'Volver a personas' }))
      .toHaveAttribute('href', '/admin/people');
  });
});

describe('AdminPersonDetail: the file', () => {
  it('shows the person, a way to edit them and the three tabs', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Rosa Huamán Torres' })).toBeInTheDocument();
    expect(screen.getByText('rosa@example.com')).toBeInTheDocument();
    expect(screen.getByText('999 111 222')).toBeInTheDocument();
    expect(screen.getByText('12345678')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a personas' })).toHaveAttribute('href', '/admin/people');
    expect(screen.getByRole('link', { name: 'Editar' })).toHaveAttribute('href', '/admin/people?edit=p-1&from=file');
    expect(screen.getAllByRole('tab').map((t) => t.textContent))
      .toEqual(['Suscripciones', 'Pagos', 'Membresía']);
    expect(screen.getByRole('tab', { name: 'Suscripciones' })).toHaveAttribute('aria-selected', 'true');
  });

  it('hands its own "Volver" to the edit form, so a save comes back with it', async () => {
    const user = userEvent.setup();
    const back = { to: '/admin/people?q=rosa', label: 'Volver a personas' };
    setup({ path: { pathname: '/admin/people/p-1', state: { back } } });

    await user.click(await screen.findByRole('link', { name: 'Editar' }));

    expect(await screen.findByTestId('list-state')).toHaveTextContent(JSON.stringify(back));
  });

  it('a person without an account has no Membresía, even asked by address', async () => {
    const { membership } = setup({ person: BRUNO, path: '/admin/people/p-2?tab=pass' });
    await screen.findByRole('heading', { name: 'Bruno Díaz' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Suscripciones', 'Pagos']);
    expect(screen.getByRole('tab', { name: 'Suscripciones' })).toHaveAttribute('aria-selected', 'true');
    expect(membership.listPeriods).not.toHaveBeenCalled();
  });

  it('says so when the person is not there', async () => {
    setup({ person: null });
    expect(await screen.findByText('No encontramos a esa persona.')).toBeInTheDocument();
  });

  it('keeps the tab in the address', async () => {
    const { user } = setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    await user.click(screen.getByRole('tab', { name: 'Pagos' }));
    expect(where()).toBe('/admin/people/p-1?tab=payments');
    await user.click(screen.getByRole('tab', { name: 'Membresía' }));
    expect(where()).toBe('/admin/people/p-1?tab=pass');
  });
});

describe('AdminPersonDetail: Suscripciones', () => {
  it('shows what each subscription is: course, plan, classes, cycle', async () => {
    setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    const first = rowOf('Parcial: 4 clases desde el 2 de diciembre');
    expect(within(first).getByText('Salsa · Principiantes')).toBeInTheDocument();
    expect(within(first).getByText('Curso · lunes y miércoles, 19:00 a 20:30')).toBeInTheDocument();
    expect(within(first).getByText('2, 7, 14 y 16 de diciembre (el 9 es feriado)')).toBeInTheDocument();
    expect(within(first).getByText('Diciembre de 2026')).toBeInTheDocument();
    const pack = rowOf('Salsa + Bachata');
    expect(within(pack).getAllByText('Completo')).toHaveLength(2);
    expect(within(pack).getByText(/Paquete · Salsa · Principiantes y Bachata · Intermedio/)).toBeInTheDocument();
  });

  it('shows the state of each: pending, confirmed, expired, rejected, cancelled', async () => {
    setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    expect(within(rowOf('Pendiente web')).getByText('Pendiente')).toBeInTheDocument();
    expect(within(rowOf('Pendiente web')).getByText('desde el 1 de diciembre')).toBeInTheDocument();
    expect(within(rowOf('Vencida web')).getByText('Vencida')).toBeInTheDocument();
    expect(within(rowOf('Parcial: 4 clases desde el 2 de diciembre')).getByText('Confirmada')).toBeInTheDocument();
    expect(within(rowOf('Paquete personalizado')).getByText('Rechazada')).toBeInTheDocument();
    expect(screen.getAllByText('Anulada')).toHaveLength(1);
  });

  it('links a web request to Inscripciones, where it is confirmed or rejected', async () => {
    setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    expect(within(rowOf('Pendiente web')).getByText(/solicitud hecha en la web/)).toBeInTheDocument();
    expect(within(rowOf('Pendiente web')).getByRole('link', { name: 'Revisar solicitud' }))
      .toHaveAttribute('href', '/admin/subscriptions?status=pending&person=p-1');
  });

  it('shows what is paid and what is left', async () => {
    setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    expect(within(rowOf('Parcial: 4 clases desde el 2 de diciembre')).getByText('Pagada · S/ 80.00')).toBeInTheDocument();
    expect(within(rowOf('Paquete · Salsa · Principiantes y Bachata · Intermedio')).getByText('Pagada S/ 100.00 de S/ 300.00 · falta S/ 200.00')).toBeInTheDocument();
    expect(within(rowOf('Pendiente web')).getByText('Sin pago registrado')).toBeInTheDocument();
    expect(screen.getByText('Pagada de más · S/ 200.00 de S/ 160.00 (S/ 40.00 de más)')).toBeInTheDocument();
  });

  it('draws its tables as cards on a phone', async () => {
    setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    expect(screen.getByRole('table').closest('.data-table')).toHaveClass('data-table--stacked');
    expect(within(rowOf('Pendiente web')).getAllByRole('cell')[3]).toHaveAttribute('data-label', 'Estado');
  });
});

describe('AdminPersonDetail: Pagos', () => {
  it('lists every payment, newest first, with what it paid', async () => {
    setup({ path: '/admin/people/p-1?tab=payments' });
    await screen.findByRole('tab', { name: 'Pagos' });
    const rows = screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent));
    expect(rows).toEqual([
      ['S/ 80.00', 'Efectivo', '1 de diciembre de 2026', 'Salsa · Principiantes, diciembre, parcial de 4 clases'],
      ['S/ 200.00', 'QR', '1 de diciembre de 2026', 'Salsa · Principiantes, diciembre, completo'],
      ['S/ 100.00', 'Transferencia', '30 de noviembre de 2026', 'Salsa + Bachata, diciembre, completo'],
    ]);
  });

  it('says so when there are no payments', async () => {
    setup({ path: '/admin/people/p-1?tab=payments', subscriptions: [] });
    expect(await screen.findByText('Todavía no hay pagos registrados.')).toBeInTheDocument();
  });
});

describe('AdminPersonDetail: Membresía', () => {
  it('shows the membresía of the account with its periods', async () => {
    const { membership } = setup({ path: '/admin/people/p-1?tab=pass' });
    expect(await screen.findByText('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).toBeInTheDocument();
    expect(membership.listPeriods).toHaveBeenCalledWith('a-1');
    expect(screen.getByText('Inactivo')).toBeInTheDocument();
  });
});

describe('AdminPersonDetail: Membresía payments', () => {
  const THREE = [
    {
      id: 'q-3', memberId: 'a-1', startsOn: '2027-01-01', endsOn: '2027-01-31',
    },
    {
      id: 'q-2', memberId: 'a-1', startsOn: '2026-12-01', endsOn: '2026-12-31',
    },
    ...PERIODS,
  ];
  const openTab = async (periods) => {
    const ctx = setup({ path: '/admin/people/p-1?tab=pass', periods });
    await screen.findByRole('heading', { name: 'Pagos registrados' });
    return ctx;
  };

  it('draws the state line, the payments table with duration and state, and the actions', async () => {
    await openTab(THREE);
    expect(screen.getByRole('button', { name: 'Registrar pago' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent))
      .toEqual(['Pago', 'Duración', 'Estado', 'Acciones']);
    const first = rowOf('Del 1 de enero de 2027 al 31 de enero de 2027');
    expect(within(first).getByText('31 días')).toBeInTheDocument();
    expect(within(first).getByText('Próximo')).toBeInTheDocument();
    const second = rowOf('Del 1 de diciembre de 2026 al 31 de diciembre de 2026');
    expect(within(second).getByText('En curso')).toBeInTheDocument();
    const last = rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026');
    expect(within(last).getByText('32 días')).toBeInTheDocument();
    expect(within(last).getByText('Vencido')).toBeInTheDocument();
    expect(within(last).getByRole('button', { name: /^Editar/ })).toBeInTheDocument();
    expect(within(last).getByRole('button', { name: /^Eliminar/ })).toBeInTheDocument();
  });

  it('registers a payment in the side panel, shows every error at once, then reads again', async () => {
    const { user, membership } = await openTab(PERIODS);
    await user.click(screen.getByRole('button', { name: 'Registrar pago' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar pago' });
    expect(within(dialog).getByLabelText('Fecha de inicio')).toHaveValue('2026-12-02');
    fireEvent.change(within(dialog).getByLabelText('Fecha de inicio'), { target: { value: '' } });
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(within(dialog).getByText('Indica la fecha de inicio.')).toBeInTheDocument();
    expect(within(dialog).getByText('Indica la fecha de fin.')).toBeInTheDocument();
    expect(membership.createPeriod).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Fecha de inicio'), { target: { value: '2026-12-02' } });
    await user.click(within(dialog).getByRole('button', { name: '+1 mes' }));
    expect(within(dialog).getByLabelText('Fecha de fin')).toHaveValue('2027-01-01');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(membership.createPeriod).toHaveBeenCalledWith({
      memberId: 'a-1', startsOn: '2026-12-02', endsOn: '2027-01-01',
    });
    await waitFor(() => expect(membership.listPeriods).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar pago' })).toBeNull());
  });

  it('starts a new payment the day after the one still running, and says so', async () => {
    const { user } = await openTab(THREE);
    await user.click(screen.getByRole('button', { name: 'Registrar pago' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar pago' });
    expect(within(dialog).getByLabelText('Fecha de inicio')).toHaveValue('2027-02-01');
    expect(within(dialog).getByText('Empieza el día siguiente al último pago vigente.')).toBeInTheDocument();
  });

  it('gives no such note when no payment is running', async () => {
    const { user } = await openTab(PERIODS);
    await user.click(screen.getByRole('button', { name: 'Registrar pago' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar pago' });
    expect(within(dialog).queryByText('Empieza el día siguiente al último pago vigente.')).toBeNull();
  });

  it('edits a payment in the side panel with its own dates', async () => {
    const { user, membership } = await openTab(PERIODS);
    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Editar/ }));
    const dialog = screen.getByRole('dialog', { name: 'Editar pago' });
    expect(within(dialog).getByLabelText('Fecha de inicio')).toHaveValue('2026-10-15');
    expect(within(dialog).getByLabelText('Fecha de fin')).toHaveValue('2026-11-15');
    fireEvent.change(within(dialog).getByLabelText('Fecha de fin'), { target: { value: '2026-11-20' } });
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    expect(membership.updatePeriod).toHaveBeenCalledWith('q-1', { startsOn: '2026-10-15', endsOn: '2026-11-20' });
    await waitFor(() => expect(membership.listPeriods).toHaveBeenCalledTimes(2));
  });

  it('asks under the row before deleting, and Cancelar leaves the payment', async () => {
    const { user, membership } = await openTab(PERIODS);
    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Eliminar/ }));
    expect(screen.getByText('¿Eliminar este pago? Esta acción no se puede deshacer.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText('¿Eliminar este pago? Esta acción no se puede deshacer.')).toBeNull();
    expect(membership.deletePeriod).not.toHaveBeenCalled();
  });

  it('deletes the payment on "Sí, eliminar el pago" and reads again', async () => {
    const { user, membership } = await openTab(PERIODS);
    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Eliminar/ }));
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar el pago' }));
    expect(membership.deletePeriod).toHaveBeenCalledWith('q-1');
    await waitFor(() => expect(membership.listPeriods).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Este pago ya no existe. Mostramos la lista al día.')).toBeNull();
  });

  it('says the payment is gone when it was deleted elsewhere before the delete', async () => {
    const { user, membership } = await openTab(PERIODS);
    membership.deletePeriod.mockResolvedValueOnce({ ok: false, code: 'NOT_FOUND' });
    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Eliminar/ }));
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar el pago' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Este pago ya no existe. Mostramos la lista al día.');
    expect(screen.queryByText('¿Eliminar este pago? Esta acción no se puede deshacer.')).toBeNull();
    expect(membership.listPeriods).toHaveBeenCalledTimes(2);
  });

  it('takes the notice away when the admin starts something else', async () => {
    const { user, membership } = await openTab(PERIODS);
    membership.deletePeriod.mockResolvedValueOnce({ ok: false, code: 'NOT_FOUND' });
    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Eliminar/ }));
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar el pago' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Este pago ya no existe. Mostramos la lista al día.');

    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Editar/ }));
    expect(screen.queryByText('Este pago ya no existe. Mostramos la lista al día.')).toBeNull();
  });

  it('says the payment is gone when it was deleted elsewhere before a correction', async () => {
    const { user, membership } = await openTab(PERIODS);
    membership.updatePeriod.mockResolvedValueOnce({ ok: false, code: 'NOT_FOUND' });
    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Editar/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Editar pago' })).getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Este pago ya no existe. Mostramos la lista al día.');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar pago' })).toBeNull());
    expect(membership.listPeriods).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['refused', () => Promise.resolve({ ok: false, code: 'FORBIDDEN' }), 'No tienes permiso para eliminar este pago o tu sesión venció. Vuelve a ingresar.'],
    ['thrown', () => Promise.reject(new Error('boom')), 'No pudimos eliminar el pago. Inténtalo de nuevo.'],
  ])('says so and keeps the question open when the delete is %s', async (_name, answer, message) => {
    const { user, membership } = await openTab(PERIODS);
    membership.deletePeriod.mockImplementationOnce(answer);
    await user.click(within(rowOf('Del 15 de octubre de 2026 al 15 de noviembre de 2026')).getByRole('button', { name: /^Eliminar/ }));
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar el pago' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('button', { name: 'Sí, eliminar el pago' })).toBeEnabled();
    expect(membership.listPeriods).toHaveBeenCalledTimes(1);
  });
});

describe('AdminPersonDetail: recording a payment', () => {
  it('asks for the three fields at once, then records the payment and reads again', async () => {
    const { user, subscriptionsAdmin } = setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    await user.click(within(rowOf('Paquete · Salsa · Principiantes y Bachata · Intermedio')).getByRole('button', { name: 'Registrar pago' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar pago' });
    expect(within(dialog).getByLabelText('Monto')).toHaveValue(200);
    await user.clear(within(dialog).getByLabelText('Monto'));
    await user.click(within(dialog).getByRole('button', { name: 'Guardar pago' }));
    expect(within(dialog).getAllByRole('alert').map((a) => a.textContent)).toEqual([
      'Escribe el monto como un número mayor que cero.',
      'Elige el medio de pago.',
    ]);
    expect(within(dialog).getByLabelText('Fecha del pago')).toHaveValue('2026-12-02');
    expect(subscriptionsAdmin.recordPayment).not.toHaveBeenCalled();
    await user.type(within(dialog).getByLabelText('Monto'), '200');
    await user.selectOptions(within(dialog).getByLabelText('Medio'), 'cash');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar pago' }));
    expect(subscriptionsAdmin.recordPayment).toHaveBeenCalledWith({
      subscriptionId: 's-2', amount: 200, method: 'cash', paidOn: '2026-12-02',
    });
    await waitFor(() => expect(subscriptionsAdmin.listDetails).toHaveBeenCalledTimes(2));
  });

  it('refuses a date after today in Lima', async () => {
    const { user, subscriptionsAdmin } = setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    await user.click(within(rowOf('Paquete · Salsa · Principiantes y Bachata · Intermedio')).getByRole('button', { name: 'Registrar pago' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar pago' });
    await user.selectOptions(within(dialog).getByLabelText('Medio'), 'cash');
    fireEvent.change(within(dialog).getByLabelText('Fecha del pago'), { target: { value: '2026-12-03' } });
    await user.click(within(dialog).getByRole('button', { name: 'Guardar pago' }));
    expect(within(dialog).getByText('La fecha del pago no puede ser posterior a hoy.')).toBeInTheDocument();
    expect(subscriptionsAdmin.recordPayment).not.toHaveBeenCalled();
  });

  it('shows the refusal of the service', async () => {
    const { user } = setup({ overrides: { recordPayment: vi.fn(async () => fail('INVALID')) } });
    await screen.findByRole('tab', { name: 'Pagos' });
    await user.click(within(rowOf('Paquete · Salsa · Principiantes y Bachata · Intermedio')).getByRole('button', { name: 'Registrar pago' }));
    const dialog = screen.getByRole('dialog', { name: 'Registrar pago' });
    await user.selectOptions(within(dialog).getByLabelText('Medio'), 'cash');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar pago' }));
    expect(await within(dialog).findByText('Revisa los datos: alguno no es válido.')).toBeInTheDocument();
  });

  it('only a confirmed subscription takes a payment', async () => {
    setup();
    await screen.findByRole('tab', { name: 'Pagos' });
    expect(within(rowOf('Pendiente web')).queryByRole('button', { name: 'Registrar pago' })).toBeNull();
    expect(within(rowOf('Vencida web')).queryByRole('button', { name: 'Registrar pago' })).toBeNull();
  });
});

// odd/tasks/cancellation-agreements T5, D5: Rosa has an open discount of S/ 20 for the class of
// Salsa the academy cancelled on 14 December (her plan l-1 is a partial of course c-1).
const CANCELLED_14 = [{
  id: 'k-1', course_id: 'c-1', date: '2026-12-14', starts_at: '19:00:00',
}];
const agreement = (extra) => ({
  id: 'g-1',
  cancellationId: 'k-1',
  planId: 'l-1',
  kind: 'discount',
  compensationId: null,
  amount: 20,
  method: null,
  refundedOn: null,
  discountUsedBy: null,
  note: null,
  ...extra,
});

describe('AdminPersonDetail: a discount for a cancelled class (D5)', () => {
  const NOTICE = 'Tiene un descuento de S/ 20.00 por la clase anulada del 14 de diciembre.';
  const pickCourse = async (user) => {
    await screen.findByRole('tab', { name: 'Pagos' });
    await user.click(screen.getByRole('button', { name: 'Nueva suscripción' }));
    const dialog = screen.getByRole('dialog', { name: 'Nueva suscripción' });
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Curso' }), 'c-1');
    await user.selectOptions(await within(dialog).findByLabelText('Ciclo'), 'y-1');
    return dialog;
  };

  it('tells the admin and lowers the amount, then marks the discount as used', async () => {
    const { user, subscriptionsAdmin, services } = setup({
      agreements: [agreement()], cancellations: CANCELLED_14,
    });
    const dialog = await pickCourse(user);
    expect(within(dialog).getByText(NOTICE)).toBeInTheDocument();
    expect(within(dialog).getByText('El ciclo completo cuesta S/ 160.00. Con el descuento, S/ 140.00.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Registrar el primer pago ahora' }));
    expect(within(dialog).getByLabelText('Monto')).toHaveValue(140);
    await user.selectOptions(within(dialog).getByLabelText('Medio'), 'cash');
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.create).toHaveBeenCalledWith({
      personId: 'p-1',
      origin: 'course',
      plans: [{ cycleId: 'y-1' }],
      amount: 140,
      payment: { amount: 140, method: 'cash', paidOn: '2026-12-02' },
    }));
    await waitFor(() => expect(services.coursesAdmin.useDiscount).toHaveBeenCalledWith({ agreementId: 'g-1', subscriptionId: 'new' }));
  });

  it('does not speak of a cancelled class when the discount comes from a change', async () => {
    const { user } = setup({
      agreements: [agreement({ cancellationId: null, postponementId: 'm-1' })], cancellations: CANCELLED_14,
    });
    const dialog = await pickCourse(user);
    expect(within(dialog).getByText('Tiene un descuento de S/ 20.00 acordado con la academia.')).toBeInTheDocument();
  });

  it('lowers an agreed amount the admin types, never below zero', async () => {
    const { user, subscriptionsAdmin } = setup({
      agreements: [agreement({ amount: 90 })], cancellations: CANCELLED_14,
    });
    const dialog = await pickCourse(user);
    await user.click(within(dialog).getByRole('radio', { name: 'Parcial' }));
    await user.selectOptions(within(dialog).getByLabelText('Primera clase'), '2026-12-02');
    await user.type(within(dialog).getByLabelText('Número de clases'), '4');
    await user.type(within(dialog).getByLabelText('Monto acordado'), '80');
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.create)
      .toHaveBeenCalledWith(expect.objectContaining({ amount: 0 })));
  });

  it('uses the oldest of several open discounts of that course', async () => {
    const { user, services } = setup({
      agreements: [agreement({ id: 'g-1' }), agreement({ id: 'g-2', amount: 50 })], cancellations: CANCELLED_14,
    });
    const dialog = await pickCourse(user);
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(services.coursesAdmin.useDiscount).toHaveBeenCalledTimes(1));
    expect(services.coursesAdmin.useDiscount).toHaveBeenCalledWith({ agreementId: 'g-1', subscriptionId: 'new' });
  });

  it('says the subscription has the discount but it was not marked as used, and retries', async () => {
    const { user, services } = setup({ agreements: [agreement()], cancellations: CANCELLED_14 });
    services.coursesAdmin.useDiscount.mockResolvedValueOnce(fail('INVALID'));
    const dialog = await pickCourse(user);
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'La suscripción quedó registrada con el descuento, pero no se pudo marcar como usado. Reintenta para que no se aplique otra vez.',
    );
    expect(within(dialog).queryByRole('button', { name: 'Crear suscripción' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Entendido' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(services.coursesAdmin.useDiscount).toHaveBeenCalledTimes(2));
    expect(services.coursesAdmin.useDiscount).toHaveBeenLastCalledWith({ agreementId: 'g-1', subscriptionId: 'new' });
    await waitFor(() => expect(where()).toBe('/admin/people/p-1'));
  });

  it.each([
    ['a used discount', { discountUsedBy: 's-9' }, CANCELLED_14],
    ['a refund', {
      kind: 'refund', amount: 20, method: 'cash', refundedOn: '2026-12-15',
    }, CANCELLED_14],
    ['a discount of another person\'s plan', { planId: 'other' }, CANCELLED_14],
  ])('changes nothing for %s', async (_name, extra, cancellations) => {
    const { user, subscriptionsAdmin, services } = setup({
      agreements: [agreement(extra)], cancellations,
    });
    const dialog = await pickCourse(user);
    expect(within(dialog).queryByText(/Tiene un descuento/)).toBeNull();
    expect(within(dialog).getByText('El ciclo completo cuesta S/ 160.00.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.create).toHaveBeenCalledWith({
      personId: 'p-1', origin: 'course', plans: [{ cycleId: 'y-1' }],
    }));
    expect(services.coursesAdmin.useDiscount).not.toHaveBeenCalled();
  });

  it('shows a refund in the payments tab as "Devolución", leaving the subscription as paid', async () => {
    const refund = agreement({
      id: 'g-9', kind: 'refund', amount: 20, method: 'qr', refundedOn: '2026-12-01',
    });
    const { user } = setup({ agreements: [refund], cancellations: CANCELLED_14 });
    await user.click(await screen.findByRole('tab', { name: 'Pagos' }));
    const line = screen.getAllByRole('row').find((r) => within(r).queryByText(/^Devolución/));
    expect(line).toHaveTextContent('S/ 20.00');
    expect(line).toHaveTextContent('QR');
    expect(line).toHaveTextContent('1 de diciembre de 2026');
    expect(line).toHaveTextContent('Devolución · Salsa · Principiantes, diciembre, parcial de 4 clases');
  });
});

describe('AdminPersonDetail: the new subscription', () => {
  const open = async (user) => {
    await screen.findByRole('tab', { name: 'Pagos' });
    await user.click(screen.getByRole('button', { name: 'Nueva suscripción' }));
    return screen.getByRole('dialog', { name: 'Nueva suscripción' });
  };

  it('opens from the address and keeps it there until it is closed', async () => {
    const { user } = setup({ path: '/admin/people/p-1?tab=payments&subscribe=1' });
    const dialog = await screen.findByRole('dialog', { name: 'Nueva suscripción' });
    expect(dialog).toHaveAttribute('open');
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(where()).toBe('/admin/people/p-1?tab=payments'));
  });

  it('the button puts it in the address', async () => {
    const { user } = setup();
    await open(user);
    expect(where()).toBe('/admin/people/p-1?subscribe=1');
  });

  it('creates a course subscription at the cycle price, with its first payment', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await open(user);
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Curso' }), 'c-1');
    await user.selectOptions(await within(dialog).findByLabelText('Ciclo'), 'y-1');
    expect(within(dialog).getByText('El ciclo completo cuesta S/ 160.00.')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Monto acordado')).toBeNull();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Registrar el primer pago ahora' }));
    expect(within(dialog).getByLabelText('Monto')).toHaveValue(160);
    await user.selectOptions(within(dialog).getByLabelText('Medio'), 'qr');
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.create).toHaveBeenCalledWith({
      personId: 'p-1',
      origin: 'course',
      plans: [{ cycleId: 'y-1' }],
      payment: { amount: 160, method: 'qr', paidOn: '2026-12-02' },
    }));
    await waitFor(() => expect(where()).toBe('/admin/people/p-1'));
    expect(subscriptionsAdmin.listDetails).toHaveBeenCalledTimes(2);
  });

  it('a partial plan asks for the amount and sends its first class and N', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await open(user);
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Curso' }), 'c-1');
    await user.selectOptions(await within(dialog).findByLabelText('Ciclo'), 'y-1');
    await user.click(within(dialog).getByRole('radio', { name: 'Parcial' }));
    await user.selectOptions(within(dialog).getByLabelText('Primera clase'), '2026-12-02');
    await user.type(within(dialog).getByLabelText('Número de clases'), '4');
    await user.type(within(dialog).getByLabelText('Monto acordado'), '80');
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.create).toHaveBeenCalledWith({
      personId: 'p-1',
      origin: 'course',
      plans: [{ cycleId: 'y-1', firstClass: '2026-12-02', classCount: 4 }],
      amount: 80,
    }));
  });

  it('a package brings its courses, one plan each, at the package price', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await open(user);
    await user.click(within(dialog).getByRole('radio', { name: 'Paquete' }));
    await user.selectOptions(await within(dialog).findByRole('combobox', { name: 'Paquete' }), 'k-1');
    expect(within(dialog).getByText('Cursos del paquete')).toBeInTheDocument();
    const cycles = await within(dialog).findAllByLabelText('Ciclo');
    expect(cycles).toHaveLength(2);
    await user.selectOptions(cycles[0], 'y-1');
    await user.selectOptions(cycles[1], 'y-2');
    expect(within(dialog).getByText(/Precio mensual del paquete.*S\/ 300\.00/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.create).toHaveBeenCalledWith({
      personId: 'p-1', origin: 'package', packageId: 'k-1', plans: [{ cycleId: 'y-1' }, { cycleId: 'y-2' }],
    }));
  });

  it('a custom package takes two or more courses and a typed amount', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await open(user);
    await user.click(within(dialog).getByRole('radio', { name: 'Paquete personalizado' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Salsa · Principiantes' }));
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    expect(within(dialog).getByText('Elige al menos dos cursos.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Bachata · Intermedio' }));
    const cycles = await within(dialog).findAllByLabelText('Ciclo');
    await user.selectOptions(cycles[0], 'y-1');
    await user.selectOptions(cycles[1], 'y-2');
    await user.type(within(dialog).getByLabelText('Monto acordado'), '250');
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.create).toHaveBeenCalledWith({
      personId: 'p-1', origin: 'custom', plans: [{ cycleId: 'y-1' }, { cycleId: 'y-2' }], amount: 250,
    }));
  });

  it('shows every error at once and sends nothing', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await open(user);
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Curso' }), 'c-1');
    await user.selectOptions(await within(dialog).findByLabelText('Ciclo'), 'y-1');
    await user.click(within(dialog).getByRole('radio', { name: 'Parcial' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Registrar el primer pago ahora' }));
    await user.clear(within(dialog).getByLabelText('Monto'));
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    const messages = within(dialog).getAllByRole('alert').map((a) => a.textContent);
    expect(messages).toEqual(expect.arrayContaining([
      'Elige la primera clase.',
      'Escribe cuántas clases, de 1 hasta las que tiene el ciclo.',
      'Escribe el monto como un número de cero en adelante.',
      'Escribe el monto como un número mayor que cero.',
      'Elige el medio de pago.',
    ]));
    expect(within(dialog).getByLabelText('Fecha del pago')).toHaveValue('2026-12-02');
    expect(subscriptionsAdmin.create).not.toHaveBeenCalled();
  });

  it('asks for the course and the cycle when nothing is chosen', async () => {
    const { user } = setup();
    const dialog = await open(user);
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    expect(within(dialog).getByText('Elige el curso.')).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Curso' }), 'c-1');
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    expect(within(dialog).getByText('Elige el ciclo.')).toBeInTheDocument();
  });

  it.each([
    ['INVALID', 'Revisa los datos: alguno no es válido.'],
    ['NOT_FOUND', 'No encontramos ese registro. Puede que otra persona lo haya cambiado. Recarga la página.'],
    ['FORBIDDEN', 'No tienes permiso para esta acción o tu sesión venció. Vuelve a ingresar.'],
    ['DUPLICATE', 'Dos planes son del mismo curso. Deja un solo plan por curso.'],
  ])('says in Spanish what a %s refusal means and keeps the panel open', async (code, message) => {
    const { user } = setup({ overrides: { create: vi.fn(async () => fail(code)) } });
    const dialog = await open(user);
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Curso' }), 'c-1');
    await user.selectOptions(await within(dialog).findByLabelText('Ciclo'), 'y-1');
    await user.click(within(dialog).getByRole('button', { name: 'Crear suscripción' }));
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    expect(where()).toBe('/admin/people/p-1?subscribe=1');
  });
});

describe('AdminPersonDetail: the Asistencia tab', () => {
  // Rosa's partial plan: Wed 2, Mon 7, Mon 14 and Wed 16 December (the 8th and 9th are holidays).
  const ONLY_PARTIAL = [SUBSCRIPTIONS[0]];
  const ABSENT = { planId: 'l-1', classDate: '2026-12-07', startsAt: '19:00' };
  const RECOVERY = {
    id: 'mk-1',
    planId: 'l-1',
    missedDate: '2026-12-07',
    missedStartsAt: '19:00',
    makeupDate: '2026-12-21',
    makeupStartsAt: '19:00',
  };
  const attendance = ({ absences = [ABSENT], makeups = [] } = {}) => ({
    forPlans: vi.fn(async () => ok({ absences, makeups })),
    removeMakeup: vi.fn(async () => ok()),
    recordMakeup: vi.fn(async () => ok({ id: 'mk-2' })),
  });

  it('appears after Membresía when attendance by course is on', async () => {
    setup({ courseAttendance: attendance() });
    await screen.findByRole('tab', { name: 'Asistencia' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent))
      .toEqual(['Suscripciones', 'Pagos', 'Membresía', 'Asistencia']);
  });

  it('shows each class of the plan with its state and the make-ups used', async () => {
    setup({
      path: '/admin/people/p-1?tab=attendance',
      subscriptions: ONLY_PARTIAL,
      courseAttendance: attendance({ makeups: [RECOVERY] }),
    });
    const table = await screen.findByRole('table', { name: 'Clases de la suscripción' });
    expect(within(rowOf('Lunes 7 de diciembre')).getByText('Recuperada el lunes 21 de diciembre')).toBeInTheDocument();
    expect(table).toBeInTheDocument();
    expect(screen.getByText('Falta del lunes 7 recuperada el lunes 21 de diciembre.')).toBeInTheDocument();
    expect(screen.getByText('No tiene faltas por recuperar.')).toBeInTheDocument();
    expect(screen.getByText('Recuperaciones: 1 de 2 usadas')).toBeInTheDocument();
  });

  it('removes a make-up only after asking, then reads the attendance again', async () => {
    const courseAttendance = attendance({ makeups: [RECOVERY] });
    const { user } = setup({
      path: '/admin/people/p-1?tab=attendance', subscriptions: ONLY_PARTIAL, courseAttendance,
    });
    await user.click(await screen.findByRole('button', { name: 'Quitar recuperación del lunes 7 de diciembre' }));
    expect(courseAttendance.removeMakeup).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Sí, quitar' }));
    expect(courseAttendance.removeMakeup).toHaveBeenCalledWith('mk-1');
    await waitFor(() => expect(courseAttendance.forPlans).toHaveBeenCalledTimes(2));
  });

  it('keeps the make-up when the question is answered "Conservar"', async () => {
    const courseAttendance = attendance({ makeups: [RECOVERY] });
    const { user } = setup({
      path: '/admin/people/p-1?tab=attendance', subscriptions: ONLY_PARTIAL, courseAttendance,
    });
    await user.click(await screen.findByRole('button', { name: 'Quitar recuperación del lunes 7 de diciembre' }));
    await user.click(screen.getByRole('button', { name: 'Conservar' }));
    expect(courseAttendance.removeMakeup).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Sí, quitar' })).toBeNull();
  });

  it('puts the hint of the absence under its select, and the error in its place when one is missing', async () => {
    const { user } = setup({
      path: '/admin/people/p-1?tab=attendance', subscriptions: ONLY_PARTIAL, courseAttendance: attendance(),
    });
    await user.click(await screen.findByRole('button', { name: 'Registrar recuperación' }));
    const panel = await screen.findByRole('dialog', { name: 'Registrar recuperación' });
    const select = within(panel).getByLabelText('Falta del plan');
    const hint = within(panel).getByText('Solo aparecen las faltas que todavía no se recuperaron.');
    expect(select).toHaveAccessibleDescription(hint.textContent);
    expect(select.nextElementSibling).toBe(hint);

    await user.selectOptions(select, 'Elige…');
    await user.click(within(panel).getByRole('button', { name: 'Registrar recuperación' }));
    expect(select).toHaveAccessibleDescription('Elige la clase que faltó.');
    expect(within(panel).queryByText('Solo aparecen las faltas que todavía no se recuperaron.')).toBeNull();
  });

  it('shows every error of the make-up form at once', async () => {
    const courseAttendance = attendance();
    const { user } = setup({
      path: '/admin/people/p-1?tab=attendance', subscriptions: ONLY_PARTIAL, courseAttendance,
    });
    await user.click(await screen.findByRole('button', { name: 'Registrar recuperación' }));
    const panel = await screen.findByRole('dialog', { name: 'Registrar recuperación' });
    // The panel opens filled in; clear both choices to see every error.
    await user.selectOptions(within(panel).getByLabelText('Falta del plan'), 'Elige…');
    await user.click(within(panel).getByRole('button', { name: /Lunes 21 de diciembre/ }));
    await user.click(within(panel).getByRole('button', { name: 'Registrar recuperación' }));
    expect(within(panel).getByText('Elige la clase que faltó.')).toBeInTheDocument();
    expect(within(panel).getByText('Elige la fecha de la recuperación.')).toBeInTheDocument();
    expect(courseAttendance.recordMakeup).not.toHaveBeenCalled();
  });

  it('records the make-up of the chosen absence on the chosen class and reads again', async () => {
    const courseAttendance = attendance();
    const { user } = setup({
      path: '/admin/people/p-1?tab=attendance', subscriptions: ONLY_PARTIAL, courseAttendance,
    });
    await user.click(await screen.findByRole('button', { name: 'Registrar recuperación' }));
    const panel = await screen.findByRole('dialog', { name: 'Registrar recuperación' });
    await user.click(within(panel).getByRole('button', { name: /Miércoles 23 de diciembre/ }));
    await user.click(within(panel).getByRole('button', { name: 'Registrar recuperación' }));
    expect(courseAttendance.recordMakeup).toHaveBeenCalledWith({
      planId: 'l-1',
      missed: { date: '2026-12-07', startsAt: '19:00' },
      makeup: { date: '2026-12-23', startsAt: '19:00' },
    });
    await waitFor(() => expect(courseAttendance.forPlans).toHaveBeenCalledTimes(2));
  });

  it('shows a package as one card: the course with attendance gets its table, the other a line', async () => {
    setup({
      path: '/admin/people/p-1?tab=attendance',
      subscriptions: [SUBSCRIPTIONS[1]],
      courseAttendance: attendance({
        absences: [{ planId: 'l-2', classDate: '2026-12-02', startsAt: '19:00' }],
      }),
    });
    expect(await screen.findByRole('heading', { name: 'Salsa + Bachata' })).toBeInTheDocument();
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getByText('Recuperaciones: no aplican')).toBeInTheDocument();
    expect(screen.getByText('El plan completo no recupera clases, porque el ciclo termina con el mes.'))
      .toBeInTheDocument();
    expect(screen.getByText(/^Bachata · Intermedio: \d+ clases inscritas, sin asistencias todavía\.$/))
      .toBeInTheDocument();
  });

  it('says upfront, in the panel, that no class is left to make up on', async () => {
    const full = attendance();
    const { user } = setup({
      path: '/admin/people/p-1?tab=attendance',
      subscriptions: ONLY_PARTIAL,
      courseAttendance: full,
      cancelledAll: true,
    });
    await user.click(await screen.findByRole('button', { name: 'Registrar recuperación' }));
    const panel = await screen.findByRole('dialog', { name: 'Registrar recuperación' });
    expect(within(panel).getByText(/^No quedan clases de Salsa · Principiantes este mes/)).toBeInTheDocument();
  });
});

describe('AdminPersonDetail: possible duplicate', () => {
  it('shows the chip and a Revisar link to the merge page for a flagged guest', async () => {
    const { user } = setup({ person: { ...BRUNO, possibleDuplicate: true } });
    expect(await screen.findByText('Posible duplicado')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Revisar el posible duplicado de Bruno Díaz' }));
    expect(where()).toBe('/admin/people/p-2/merge');
  });

  it('shows nothing of it for a person that is not flagged', async () => {
    setup({ person: BRUNO });
    await screen.findByText('Bruno Díaz');
    expect(screen.queryByText('Posible duplicado')).not.toBeInTheDocument();
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminPersonDetail on a phone', () => {
  it('puts the way back, the name, whether they have an account and "Nueva suscripción" in the top bar', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    const { user } = setup({ bar });

    expect(await within(bar).findByRole('heading', { level: 1, name: 'Rosa Huamán Torres' })).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Volver a personas' })).toHaveAttribute('href', '/admin/people');
    expect(within(bar).getByText('Con cuenta')).toBeInTheDocument();
    // Moved, not copied: the file keeps its region and "Editar", and no second way back or name.
    const file = screen.getByRole('region', { name: 'Rosa Huamán Torres' });
    expect(within(file).queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(within(file).queryByRole('link', { name: 'Volver a personas' })).not.toBeInTheDocument();
    expect(within(file).queryByRole('button', { name: 'Nueva suscripción' })).not.toBeInTheDocument();
    expect(within(file).getByRole('link', { name: 'Editar' })).toBeInTheDocument();

    expect(within(bar).getByRole('button', { name: 'Nueva suscripción' })).toHaveAttribute('data-creates');
    await user.click(within(bar).getByRole('button', { name: 'Nueva suscripción' }));
    expect(where()).toBe('/admin/people/p-1?subscribe=1');
  });

  it('keeps the way back in the top bar while the file loads', () => {
    const bar = document.body.appendChild(document.createElement('div'));
    setup({ bar });

    expect(within(bar).getByRole('heading', { level: 1, name: 'Persona' })).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Volver a personas' })).toHaveAttribute('href', '/admin/people');
    expect(within(screen.getByRole('region', { name: 'Persona' })).queryByRole('link')).not.toBeInTheDocument();
  });
});
