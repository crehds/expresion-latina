import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminSubscriptions from './AdminSubscriptions';

// T7 owns the two shared fields; here they are stand-ins with the same props.
vi.mock('../../features/subscriptions/ui/PlanEditor', () => ({
  default: ({
    courseId, value, onChange, error,
  }) => (
    <div role="group" aria-label={`Plan de ${courseId}`}>
      <span>{value.kind}</span>
      <button
        type="button"
        onClick={() => onChange({
          ...value, kind: 'partial', firstClass: '2026-12-07', classCount: 4,
        })}
      >
        Pasar a parcial
      </button>
      <button
        type="button"
        onClick={() => onChange({
          ...value, kind: 'partial', firstClass: '', classCount: '',
        })}
      >
        Parcial vacío
      </button>
      {error && <p role="alert">{JSON.stringify(error)}</p>}
    </div>
  ),
}));
vi.mock('../../features/subscriptions/ui/PaymentFields', () => ({
  default: ({ value, onChange, errors }) => (
    <div>
      <input aria-label="Monto" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })} />
      <select aria-label="Medio" value={value.method} onChange={(e) => onChange({ ...value, method: e.target.value })}>
        <option value="">Elige…</option>
        <option value="transfer">Transferencia</option>
      </select>
      <input aria-label="Fecha del pago" value={value.paidOn} onChange={(e) => onChange({ ...value, paidOn: e.target.value })} />
      {Object.values(errors ?? {}).map((message) => <p key={message} role="alert">{message}</p>)}
    </div>
  ),
}));

const ok = (data = null) => ({ ok: true, data });
const slotRow = (id, weekday, cycle = 'y-1') => ({
  id, cycle_id: cycle, weekday, starts_at: '19:00:00', ends_at: '20:30:00',
});
const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  teachers: [],
  teacherGenres: [],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  holidays: [{ day: '2026-12-08', name: 'Inmaculada' }, { day: '2026-12-09', name: 'Ayacucho' }],
  courses: [],
  courseCycles: [],
  cycleSlots: [slotRow('s-1', 1), slotRow('s-2', 3), slotRow('s-3', 2, 'y-2'), slotRow('s-4', 4, 'y-2')],
};
const COURSES = [
  {
    id: 'c-1', genreId: 'salsa', teacherId: null, roomId: 'sala-1', level: 'Principiantes', note: null, coursePrice: null, startsOn: '2026-12-01', endsOn: null,
  },
  {
    id: 'c-2', genreId: 'bachata', teacherId: null, roomId: 'sala-1', level: 'Intermedio', note: null, coursePrice: null, startsOn: '2026-12-01', endsOn: null,
  },
];
const CYCLES = [
  {
    id: 'y-1', courseId: 'c-1', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 160,
  },
  {
    id: 'y-2', courseId: 'c-2', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 180,
  },
];

const plan = (courseId, cycleId) => ({
  id: `p-${courseId}`, courseId, cycleId, firstClass: null, classCount: null,
});
const row = (id, personFullName, status, extra = {}) => ({
  hasAccount: true,
  id,
  personId: `person-${id}`,
  personFullName,
  origin: 'course',
  packageId: null,
  packageName: null,
  source: 'web',
  status,
  amount: 160,
  paidTotal: 0,
  createdAt: '2026-11-30T15:00:00Z',
  decidedAt: null,
  rejectionReason: null,
  ...extra,
});
const single = (id, name, extra = {}) => row(id, name, 'pending', {
  origin: 'single',
  amount: 35,
  singleClassName: 'Taller de giros de salsa',
  singleClassDay: '2026-12-12',
  singleClassStartsAt: '19:00:00',
  singleClassEndsAt: '21:00:00',
  possibleDuplicate: false,
  hasAccount: false,
  ...extra,
});
const detail = (id, extra = {}) => ({
  id, plans: [plan('c-1', 'y-1')], payments: [], expiresAt: '2027-01-01T00:00:00Z', ...extra,
});
const LIST = [
  row('s1', 'Bruno Salas Vidal', 'pending', { amount: 180 }),
  row('s2', 'Carla Mendoza Ruiz', 'pending', { createdAt: '2026-12-01T15:00:00Z' }),
  row('s3', 'Ana Quispe Mamani', 'confirmed', {
    origin: 'package', packageId: 'k-1', packageName: 'Salsa + Bachata', amount: 300, paidTotal: 300,
  }),
  row('s4', 'Darío Huamán Soto', 'rejected', { rejectionReason: 'No quedan cupos en ese horario' }),
  row('s5', 'Elena Ríos', 'pending', { amount: null }),
];
const DETAILS = [
  detail('s1', { plans: [plan('c-2', 'y-2')] }),
  detail('s2'),
  detail('s3', {
    plans: [plan('c-1', 'y-1'), plan('c-2', 'y-2')],
    payments: [{
      id: 'q-1', amount: 300, method: 'transfer', paidOn: '2026-11-30',
    }],
  }),
  detail('s4'),
  detail('s5', { expiresAt: '2026-11-30T05:00:00Z' }),
];

function FileStub() {
  const { state } = useLocation();
  return <p data-testid="file-state">{JSON.stringify(state?.back ?? null)}</p>;
}

function setup({
  admin = {}, path = '/admin/subscriptions', agreements = [], useDiscount = undefined, list = LIST,
  details = DETAILS,
} = {}) {
  const subscriptionsAdmin = {
    list: vi.fn(async () => ok(list)),
    listDetails: vi.fn(async () => ok(details)),
    confirm: vi.fn(async () => ok()),
    reject: vi.fn(async () => ok()),
    ...admin,
  };
  const services = {
    catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
    coursesAdmin: {
      listCourses: vi.fn(async () => ok(COURSES)),
      listCycles: vi.fn(async () => ok(CYCLES)),
      listAgreements: vi.fn(async () => ok(agreements)),
      listCancellations: vi.fn(async () => ok([{
        id: 'k-1', courseId: 'c-1', date: '2026-12-14', startsAt: '19:00',
      }])),
      useDiscount: useDiscount ?? vi.fn(async () => ok()),
    },
    subscriptionsAdmin,
  };
  function Where() {
    const { pathname, search } = useLocation();
    return <p data-testid="where">{pathname + search}</p>;
  }
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/admin/subscriptions" element={<AdminSubscriptions />} />
          <Route path="/admin/people/:personId" element={<FileStub />} />
          <Route path="/admin/people/:personId/merge" element={<FileStub />} />
        </Routes>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return { subscriptionsAdmin, services, user: userEvent.setup() };
}

const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('link')[0].textContent);
const filter = (user, label) => user.click(screen.getByRole('radio', { name: label }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T15:00:00Z') });
});
afterEach(() => vi.useRealTimers());

describe('AdminSubscriptions filters', () => {
  it('opens on Pendientes and shows who, what, price and since', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Inscripciones' })).toBeInTheDocument();
    await screen.findByText('Bruno Salas Vidal');
    expect(names()).toEqual(['Bruno Salas Vidal', 'Carla Mendoza Ruiz']);
    const bruno = screen.getByRole('row', { name: /Bruno/ });
    expect(bruno).toHaveTextContent('Bachata · Intermedio');
    expect(bruno).toHaveTextContent('Completo · 9 clases, diciembre');
    expect(bruno).toHaveTextContent('S/ 180.00');
    expect(bruno).toHaveTextContent('30 de noviembre de 2026');
    expect(screen.getByRole('row', { name: /Carla/ })).toHaveTextContent('Completo · 8 clases, diciembre');
  });

  it('filters Confirmadas with the payment, Rechazadas with the reason and Vencidas', async () => {
    const { user } = setup();
    await screen.findByText('Bruno Salas Vidal');
    await filter(user, 'Confirmadas');
    expect(names()).toEqual(['Ana Quispe Mamani']);
    expect(screen.getByRole('row', { name: /Ana/ })).toHaveTextContent('Paquete Salsa + Bachata');
    expect(screen.getByRole('row', { name: /Ana/ })).toHaveTextContent('Pagó S/ 300.00 por transferencia el 30 de noviembre de 2026');
    await filter(user, 'Rechazadas');
    expect(names()).toEqual(['Darío Huamán Soto']);
    expect(screen.getByRole('row', { name: /Darío/ })).toHaveTextContent('No quedan cupos en ese horario');
    await filter(user, 'Vencidas');
    expect(names()).toEqual(['Elena Ríos']);
    expect(screen.getByRole('row', { name: /Elena/ })).toHaveTextContent('Sin precio');
    expect(screen.getByRole('row', { name: /Elena/ })).toHaveTextContent('El ciclo terminó sin confirmación');
  });

  it('shows Persona eliminada, with no link, for a deleted person and the paid total with the method label', async () => {
    const { user } = setup({
      admin: {
        list: vi.fn(async () => ok([
          row('s6', null, 'confirmed', { personId: null, amount: 160, paidTotal: 90 }),
          row('s7', null, 'pending', { personId: null }),
        ])),
        listDetails: vi.fn(async () => ok([
          detail('s6', {
            payments: [
              {
                id: 'q-1', amount: 50, method: 'qr', paidOn: '2026-11-30',
              },
              {
                id: 'q-2', amount: 40, method: 'cash', paidOn: '2026-12-01',
              },
            ],
          }),
          detail('s7'),
        ])),
      },
    });
    await screen.findByText('Persona eliminada');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirmar Persona eliminada' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await filter(user, 'Confirmadas');
    expect(screen.getByRole('row', { name: /Persona eliminada/ })).toHaveTextContent('Pagó S/ 90.00 en 2 pagos');
  });

  it('names the course of each plan of a package', async () => {
    const { user } = setup();
    await screen.findByText('Bruno Salas Vidal');
    await filter(user, 'Confirmadas');
    const ana = screen.getByRole('row', { name: /Ana/ });
    expect(ana).toHaveTextContent('Salsa · Principiantes: Completo · 8 clases, diciembre');
    expect(ana).toHaveTextContent('Bachata · Intermedio: Completo · 9 clases, diciembre');
  });

  it('titles a compensation subscription "Compensación", not as a course (D5)', async () => {
    const compensation = row('s9', 'Marta Paz', 'confirmed', { origin: 'compensation', source: 'admin', amount: 0 });
    const { user } = setup({
      admin: {
        list: vi.fn(async () => ok([...LIST, compensation])),
        listDetails: vi.fn(async () => ok([...DETAILS, detail('s9')])),
      },
    });
    await screen.findByText('Bruno Salas Vidal');
    await filter(user, 'Confirmadas');
    expect(screen.getByRole('row', { name: /Marta/ })).toHaveTextContent('Compensación');
  });

  it('keeps an expired pending request out of Pendientes', async () => {
    setup();
    await screen.findByText('Bruno Salas Vidal');
    expect(screen.queryByText('Elena Ríos')).not.toBeInTheDocument();
  });

  it('reads ?status= and writes it back when the filter changes', async () => {
    const { user } = setup({ path: '/admin/subscriptions?status=rejected' });
    await screen.findByText('Darío Huamán Soto');
    expect(screen.getByRole('radio', { name: 'Rechazadas' })).toBeChecked();
    await filter(user, 'Vencidas');
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/subscriptions?status=expired');
  });

  it('falls back to Pendientes on an unknown ?status=', async () => {
    setup({ path: '/admin/subscriptions?status=nope' });
    await screen.findByText('Bruno Salas Vidal');
    expect(screen.getByRole('radio', { name: 'Pendientes' })).toBeChecked();
  });

  it('sends ?person= to the list, says whose, and links the name to the person', async () => {
    const { subscriptionsAdmin, user } = setup({ path: '/admin/subscriptions?person=person-s1' });
    await screen.findByText('Bruno Salas Vidal');
    expect(subscriptionsAdmin.list).toHaveBeenCalledWith({ personId: 'person-s1' });
    expect(subscriptionsAdmin.listDetails).toHaveBeenCalledWith({ personId: 'person-s1' });
    await user.click(screen.getByRole('link', { name: 'Bruno Salas Vidal' }));
    expect(JSON.parse((await screen.findByTestId('file-state')).textContent))
      .toEqual({ to: '/admin/subscriptions?person=person-s1', label: 'Volver a inscripciones' });
  });

  it('says so when a filter is empty, and when the load fails', async () => {
    const empty = vi.fn(async () => ok([]));
    const { user } = setup({ admin: { list: empty, listDetails: empty } });
    expect(await screen.findByText(/No hay inscripciones pendientes/)).toBeInTheDocument();
    await filter(user, 'Vencidas');
    expect(screen.getByText('No hay inscripciones vencidas.')).toBeInTheDocument();
  });

  it('shows an error with a retry when the load fails', async () => {
    const list = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
      .mockResolvedValue(ok(LIST));
    const { user } = setup({ admin: { list } });
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Bruno Salas Vidal')).toBeInTheDocument();
  });

  it('stacks the rows on a phone: each cell carries its header', async () => {
    setup();
    await screen.findByText('Bruno Salas Vidal');
    expect(document.querySelector('.data-table--stacked')).not.toBeNull();
    const cells = within(screen.getByRole('row', { name: /Bruno/ })).getAllByRole('cell');
    expect(cells.map((c) => c.getAttribute('data-label'))).toEqual(['Quién', 'Qué pidió', 'Precio', 'Desde', 'Acciones']);
  });
});

const openConfirm = async (user, who = 'Carla') => {
  await screen.findByText('Bruno Salas Vidal');
  await user.click(within(screen.getByRole('row', { name: new RegExp(who) })).getByRole('button', { name: /^Confirmar / }));
  return screen.findByRole('dialog', { name: 'Confirmar inscripción' });
};
const pay = (dialog, { amount = '160', method = 'transfer', paidOn = '2026-12-01' } = {}) => {
  fireEvent.change(within(dialog).getByLabelText('Monto'), { target: { value: amount } });
  fireEvent.change(within(dialog).getByLabelText('Medio'), { target: { value: method } });
  fireEvent.change(within(dialog).getByLabelText('Fecha del pago'), { target: { value: paidOn } });
};

describe('AdminSubscriptions confirm', () => {
  it('names who asked and since when under the title of both panels', async () => {
    const { user } = setup();
    const subtitle = 'Carla Mendoza Ruiz · Pendiente desde el 1 de diciembre de 2026';
    const confirm = await openConfirm(user);
    expect(within(confirm).getByText(subtitle)).toHaveClass('slide-over__subtitle');
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));

    await user.click(within(screen.getByRole('row', { name: /Carla/ })).getByRole('button', { name: /^Rechazar / }));
    const reject = await screen.findByRole('dialog', { name: 'Rechazar inscripción' });
    expect(within(reject).getByText(subtitle)).toHaveClass('slide-over__subtitle');
  });

  it('confirms the full plan with its payment, sends no plans, and reloads', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await openConfirm(user);
    expect(dialog).toHaveTextContent('Carla Mendoza Ruiz');
    expect(dialog).toHaveTextContent(/Pidió\s*Salsa · Principiantes/);
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('160');
    pay(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.confirm).toHaveBeenCalledWith({
      id: 's2', payment: { amount: 160, method: 'transfer', paidOn: '2026-12-01' },
    }));
    await waitFor(() => expect(subscriptionsAdmin.list).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
  });

  it('adjusts the plan to a partial: sends the plans and the agreed amount', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await openConfirm(user);
    await user.click(within(dialog).getByRole('button', { name: 'Pasar a parcial' }));
    pay(dialog, { amount: '80' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.confirm).toHaveBeenCalledWith({
      id: 's2',
      payment: { amount: 80, method: 'transfer', paidOn: '2026-12-01' },
      amount: 80,
      plans: [{ cycleId: 'y-1', firstClass: '2026-12-07', classCount: 4 }],
    }));
  });

  it('shows every error at once and sends nothing', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await openConfirm(user);
    await user.click(within(dialog).getByRole('button', { name: 'Parcial vacío' }));
    fireEvent.change(within(dialog).getByLabelText('Monto'), { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText('Fecha del pago'), { target: { value: '' } });
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    expect(within(dialog).getByText('Escribe un monto mayor que cero.')).toBeInTheDocument();
    expect(within(dialog).getByText('Elige el medio de pago.')).toBeInTheDocument();
    expect(within(dialog).getByText('Elige la fecha del pago.')).toBeInTheDocument();
    expect(within(dialog).getByText(/Elige la primera clase/)).toBeInTheDocument();
    expect(subscriptionsAdmin.confirm).not.toHaveBeenCalled();
  });

  it('says a request that expired cannot be confirmed, and reloads', async () => {
    const { user, subscriptionsAdmin } = setup({
      admin: { confirm: vi.fn(async () => ({ ok: false, code: 'EXPIRED' })) },
    });
    const dialog = await openConfirm(user);
    pay(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    expect(await within(dialog).findByText('Esta solicitud venció: el ciclo ya terminó y no se puede confirmar.')).toBeInTheDocument();
    await waitFor(() => expect(subscriptionsAdmin.list).toHaveBeenCalledTimes(2));
  });

  it('keeps the panel open with the fixed message on another failure', async () => {
    const { user } = setup({ admin: { confirm: vi.fn(async () => ({ ok: false, code: 'UNKNOWN' })) } });
    const dialog = await openConfirm(user);
    pay(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    expect(await within(dialog).findByText('No pudimos guardar los cambios. Inténtalo de nuevo.')).toBeInTheDocument();
  });
});

// odd/tasks/cancellation-agreements T5, D5: Carla (person-s2) has an open discount of S/ 20 for a
// class of Salsa the academy cancelled; her earlier plan is on another row.
describe('AdminSubscriptions confirm with a discount (D5)', () => {
  const earlier = row('s8', 'Carla Mendoza Ruiz', 'confirmed', {
    personId: 'person-s2', source: 'admin', amount: 100,
  });
  const discount = (extra = {}) => ({
    id: 'g-1',
    cancellationId: 'k-1',
    planId: 'pl-8',
    kind: 'discount',
    amount: 20,
    discountUsedBy: null,
    ...extra,
  });
  const withEarlier = (agreements, useDiscount) => setup({
    agreements,
    useDiscount,
    list: [...LIST, earlier],
    details: [...DETAILS, detail('s8', { plans: [{ ...plan('c-1', 'y-1'), id: 'pl-8' }] })],
  });
  const NOTICE = 'Tiene un descuento de S/ 20.00 por la clase anulada del 14 de diciembre.';

  it('tells the admin, lowers the amount, confirms and marks the discount as used', async () => {
    const { user, subscriptionsAdmin, services } = withEarlier([discount()]);
    const dialog = await openConfirm(user);
    expect(within(dialog).getByText(NOTICE)).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('140');
    pay(dialog, { amount: '140' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.confirm).toHaveBeenCalledWith({
      id: 's2', amount: 140, payment: { amount: 140, method: 'transfer', paidOn: '2026-12-01' },
    }));
    await waitFor(() => expect(services.coursesAdmin.useDiscount)
      .toHaveBeenCalledWith({ agreementId: 'g-1', subscriptionId: 's2' }));
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
  });

  it('keeps the balance: the agreed amount is the discounted price, whatever the first payment', async () => {
    const { user, subscriptionsAdmin } = withEarlier([discount()]);
    const dialog = await openConfirm(user);
    pay(dialog, { amount: '50' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.confirm).toHaveBeenCalledWith({
      id: 's2', amount: 140, payment: { amount: 50, method: 'transfer', paidOn: '2026-12-01' },
    }));
  });

  it('says the request has the discount but it was not marked as used, and retries', async () => {
    const useDiscount = vi.fn().mockResolvedValueOnce({ ok: false, code: 'INVALID' }).mockResolvedValue(ok());
    const { user, subscriptionsAdmin } = withEarlier([discount()], useDiscount);
    const dialog = await openConfirm(user);
    pay(dialog, { amount: '140' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'La suscripción quedó registrada con el descuento, pero no se pudo marcar como usado. Reintenta para que no se aplique otra vez.',
    );
    expect(within(dialog).queryByRole('button', { name: 'Confirmar inscripción' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Entendido' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(useDiscount).toHaveBeenCalledTimes(2));
    expect(useDiscount).toHaveBeenLastCalledWith({ agreementId: 'g-1', subscriptionId: 's2' });
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
    expect(subscriptionsAdmin.confirm).toHaveBeenCalledTimes(1);
  });

  it('sends no amount for a request without one, even with a discount', async () => {
    const { user, subscriptionsAdmin } = setup({
      agreements: [discount()],
      list: [...LIST.map((r) => (r.id === 's2' ? { ...r, amount: null } : r)), earlier],
      details: [...DETAILS, detail('s8', { plans: [{ ...plan('c-1', 'y-1'), id: 'pl-8' }] })],
    });
    const dialog = await openConfirm(user);
    pay(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.confirm).toHaveBeenCalledWith({
      id: 's2', payment: { amount: 160, method: 'transfer', paidOn: '2026-12-01' },
    }));
  });

  it('asks no payment when the discount covers the whole price: confirms with 0 and marks it used', async () => {
    const { user, subscriptionsAdmin, services } = withEarlier([discount({ amount: 160 })]);
    const dialog = await openConfirm(user);
    expect(within(dialog).getByText('El descuento cubre todo el precio: no hay pago que registrar.')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Monto')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.confirm).toHaveBeenCalledWith({ id: 's2', amount: 0 }));
    await waitFor(() => expect(services.coursesAdmin.useDiscount)
      .toHaveBeenCalledWith({ agreementId: 'g-1', subscriptionId: 's2' }));
  });

  it.each([
    ['no agreements', []],
    ['a used discount', [discount({ discountUsedBy: 's-9' })]],
    ['a refund', [discount({ kind: 'refund' })]],
    ['a discount of another person', [discount({ planId: 'p-c-2' })]],
  ])('changes nothing with %s', async (_name, agreements) => {
    const { user, subscriptionsAdmin, services } = withEarlier(agreements);
    const dialog = await openConfirm(user);
    expect(within(dialog).queryByText(/Tiene un descuento/)).toBeNull();
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('160');
    pay(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.confirm).toHaveBeenCalledWith({
      id: 's2', payment: { amount: 160, method: 'transfer', paidOn: '2026-12-01' },
    }));
    expect(services.coursesAdmin.useDiscount).not.toHaveBeenCalled();
  });
});

describe('AdminSubscriptions reject', () => {
  const openReject = async (user) => {
    await screen.findByText('Bruno Salas Vidal');
    await user.click(within(screen.getByRole('row', { name: /Bruno/ })).getByRole('button', { name: /^Rechazar / }));
    return screen.findByRole('dialog', { name: 'Rechazar inscripción' });
  };

  it('rejects with a reason', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await openReject(user);
    expect(dialog).toHaveTextContent(/Pidió\s*Bachata · Intermedio/);
    await user.type(within(dialog).getByLabelText('Motivo'), 'No quedan cupos');
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.reject).toHaveBeenCalledWith('s1', 'No quedan cupos'));
    await waitFor(() => expect(subscriptionsAdmin.list).toHaveBeenCalledTimes(2));
  });

  it('rejects without a reason', async () => {
    const { user, subscriptionsAdmin } = setup();
    const dialog = await openReject(user);
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.reject).toHaveBeenCalledWith('s1', ''));
  });

  it('refuses a reason over 500 characters and keeps the panel on a failure', async () => {
    const reject = vi.fn(async () => ({ ok: false, code: 'NETWORK' }));
    const { user } = setup({ admin: { reject } });
    const dialog = await openReject(user);
    fireEvent.change(within(dialog).getByLabelText('Motivo'), { target: { value: 'x'.repeat(501) } });
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar inscripción' }));
    expect(within(dialog).getByText('Escribe un motivo de hasta 500 caracteres.')).toBeInTheDocument();
    expect(reject).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Motivo'), { target: { value: 'ok' } });
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar inscripción' }));
    expect(await within(dialog).findByText('No hay conexión. Revisa tu internet e inténtalo de nuevo.')).toBeInTheDocument();
  });
});

describe('AdminSubscriptions single-class rows', () => {
  const SINGLES = [
    single('s8', 'Ana Quispe', { possibleDuplicate: true }),
    single('s9', 'Lucía Paredes Ñahui'),
  ];
  const withSingles = () => setup({
    admin: {
      list: vi.fn(async () => ok([...SINGLES, LIST[0]])),
      listDetails: vi.fn(async () => ok([detail('s8', { plans: [] }), detail('s9', { plans: [] }), DETAILS[0]])),
    },
  });

  it('says the new subtitle', async () => {
    setup();
    expect(await screen.findByText(/también las de clases sueltas/)).toHaveTextContent(
      'Solicitudes que las personas hacen desde la web, también las de clases sueltas. Una pendiente de un curso no da lugar en la lista de la clase; una de clase suelta sí ocupa un lugar.',
    );
  });

  it('shows the class, when it is, the Clase suelta tag and the price', async () => {
    withSingles();
    await screen.findByText('Lucía Paredes Ñahui');
    const lucia = screen.getByRole('row', { name: /Lucía/ });
    expect(lucia).toHaveTextContent('Taller de giros de salsa');
    expect(lucia).toHaveTextContent('sábado 12 de diciembre, 19:00 a 21:00');
    expect(lucia).toHaveTextContent('Clase suelta');
    expect(lucia).toHaveTextContent('S/ 35.00');
    expect(lucia).not.toHaveTextContent('Posible duplicado');
    expect(screen.getByRole('row', { name: /Bruno/ })).not.toHaveTextContent('Clase suelta');
  });

  it('says under each name whether the person has an account', async () => {
    withSingles();
    await screen.findByText('Lucía Paredes Ñahui');
    expect(screen.getByRole('row', { name: /Lucía/ })).toHaveTextContent('Sin cuenta');
    expect(screen.getByRole('row', { name: /Bruno/ })).toHaveTextContent('Con cuenta');
  });

  it('flags a possible duplicate with a Revisar link to the merge page that keeps the way back', async () => {
    const { user } = withSingles();
    const ana = (await screen.findAllByRole('row')).find((r) => /Ana Quispe/.test(r.textContent));
    expect(ana).toHaveTextContent('Posible duplicado');
    await user.click(within(ana).getByRole('link', { name: 'Revisar el posible duplicado de Ana Quispe' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/people/person-s8/merge');
    expect(screen.getByTestId('file-state')).toHaveTextContent('"label":"Volver a inscripciones"');
  });

  it('confirms and rejects a single-class sign-up as any other', async () => {
    const { user, subscriptionsAdmin } = withSingles();
    await screen.findByText('Lucía Paredes Ñahui');
    await user.click(screen.getByRole('button', { name: 'Rechazar Lucía Paredes Ñahui' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/Pidió\s*Taller de giros de salsa/);
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar inscripción' }));
    await waitFor(() => expect(subscriptionsAdmin.reject).toHaveBeenCalledWith('s9', ''));
  });
});
