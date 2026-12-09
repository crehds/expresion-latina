import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminSingleClassDetail from './AdminSingleClassDetail';

const ok = (data = null) => ({ ok: true, data });

const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }],
  teachers: [{ id: 't-1', name: 'Valeria Montoya Ríos' }],
  holidays: [],
};
const KLASS = {
  id: 'c-1',
  name: 'Taller de giros de salsa',
  genreId: 'salsa',
  genreName: 'Salsa',
  teacherId: 't-1',
  teacherName: 'Valeria Montoya Ríos',
  day: '2026-12-12',
  startsAt: '19:00',
  endsAt: '21:00',
  price: 35,
  places: 20,
  taken: 18,
  confirmed: 12,
  pending: 6,
};
const signup = (id, fullName, status, extra = {}) => ({
  subscriptionId: `s-${id}`,
  personId: `p-${id}`,
  fullName,
  hasAccount: false,
  contact: `${id}@example.test`,
  kind: 'email',
  status,
  possibleDuplicate: false,
  absent: false,
  amount: 35,
  createdAt: '2026-12-02T15:00:00Z',
  ...extra,
});
const SIGNUPS = [
  signup('b', 'Bruno Salas Vidal', 'confirmed', { hasAccount: true }),
  signup('r', 'Rosa Huamán Torres', 'confirmed'),
  signup('a', 'Ana Quispe', 'pending', { possibleDuplicate: true }),
  signup('l', 'Lucía Paredes Ñahui', 'pending', { contact: '+51934567890', kind: 'phone' }),
];

function PersonStub() {
  const { state } = useLocation();
  return <p data-testid="person-state">{JSON.stringify(state?.back ?? null)}</p>;
}

function setup({
  admin = {}, subscriptions = {}, now = '2026-12-03T15:00:00Z', bar = null,
} = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  const singleClassesAdmin = {
    get: vi.fn(async () => ok(KLASS)),
    signups: vi.fn(async () => ok(SIGNUPS)),
    clashes: vi.fn(async () => ok([])),
    save: vi.fn(async () => ok({ id: 'c-1' })),
    markAbsence: vi.fn(async () => ok()),
    clearAbsence: vi.fn(async () => ok()),
    ...admin,
  };
  const subscriptionsAdmin = {
    confirm: vi.fn(async () => ok()),
    reject: vi.fn(async () => ok()),
    ...subscriptions,
  };
  const services = {
    singleClassesAdmin,
    subscriptionsAdmin,
    catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={['/admin/single-classes/c-1']}>
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/single-classes/:classId" element={<AdminSingleClassDetail />} />
            <Route path="/admin/people/:personId" element={<PersonStub />} />
            <Route path="/admin/people/:personId/merge" element={<PersonStub />} />
          </Routes>
        </AdminBarContext.Provider>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return { singleClassesAdmin, subscriptionsAdmin };
}

afterEach(() => { vi.useRealTimers(); });

// Only Date is faked, so the clock of the class holds while the user types.
const click = (element) => userEvent.click(element);

describe('AdminSingleClassDetail before the class', () => {
  it('says the places left, the counts and the sign-ups', async () => {
    setup();
    expect(await screen.findByText('Quedan 2 lugares')).toBeInTheDocument();
    expect(screen.getByText('18 de 20 lugares ocupados · 12 confirmadas · 6 pendientes')).toBeInTheDocument();
    expect(screen.getByText('Faltan 9 días')).toBeInTheDocument();
    expect(screen.getByText('Todas 4 · Pendientes 2 · Confirmadas 2')).toBeInTheDocument();
    expect(screen.getByText('+51 934 567 890')).toBeInTheDocument();
    expect(screen.getAllByText('Posible duplicado')).toHaveLength(1);
  });

  it('sends the possible duplicate to the merge page with this class as the way back', async () => {
    setup();
    const link = await screen.findByRole('link', { name: 'Revisar el posible duplicado de Ana Quispe' });
    expect(link).toHaveAttribute('href', '/admin/people/p-a/merge');
    await click(link);
    expect(JSON.parse(screen.getByTestId('person-state').textContent)).toEqual({
      to: '/admin/single-classes/c-1', label: 'Volver a la clase suelta',
    });
  });

  it('rejects a pending sign-up and shows the place free at once', async () => {
    const { singleClassesAdmin, subscriptionsAdmin } = setup();
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Rechazar la inscripción de Ana Quispe' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rechazar inscripción' });
    expect(subscriptionsAdmin.listDetails).toBeUndefined();
    singleClassesAdmin.get.mockResolvedValue(ok({ ...KLASS, taken: 17, pending: 5 }));
    singleClassesAdmin.signups.mockResolvedValue(ok(SIGNUPS.map((s) => (
      s.subscriptionId === 's-a' ? { ...s, status: 'rejected' } : s
    ))));
    await click(within(dialog).getByRole('button', { name: 'Rechazar inscripción' }));
    expect(subscriptionsAdmin.reject).toHaveBeenCalledWith('s-a', '');
    expect(await screen.findByText('Quedan 3 lugares')).toBeInTheDocument();
    expect(screen.getByText(
      'Rechazaste la inscripción de Ana Quispe: su lugar quedó libre y se suma a los que quedan.',
    )).toBeInTheDocument();
    expect(screen.getByText('Su lugar quedó libre')).toBeInTheDocument();
  });

  it('opens the confirm panel of the same Inscripciones for a pending sign-up', async () => {
    setup();
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Confirmar el pago de Ana Quispe' }));
    const dialog = await screen.findByRole('dialog', { name: 'Confirmar inscripción' });
    expect(within(dialog).getByText('Taller de giros de salsa')).toBeInTheDocument();
  });

  it('edits the class in the same panel, filled in', async () => {
    const { singleClassesAdmin } = setup();
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Editar' }));
    await waitFor(() => expect(screen.getByRole('form', { name: 'Editar clase suelta' })).toBeInTheDocument());
    expect(screen.getByLabelText('Nombre de la clase')).toHaveValue('Taller de giros de salsa');
    await click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(singleClassesAdmin.save).toHaveBeenCalledWith(expect.objectContaining({
      id: 'c-1', genreId: 'salsa', teacherId: 't-1', price: 35, places: 20,
    }));
  });
});

describe('AdminSingleClassDetail after the class started', () => {
  const AFTER = '2026-12-13T03:00:00Z';
  const SIGNED = [
    ...SIGNUPS.slice(0, 2).map((s, i) => (i === 1 ? { ...s, absent: true } : s)),
    signup('a', 'Ana Quispe', 'expired'),
  ];

  it('shows who came, with the pending ones expired', async () => {
    setup({ now: AFTER, admin: { signups: vi.fn(async () => ok(SIGNED)) } });
    expect(await screen.findByText('Quién vino')).toBeInTheDocument();
    expect(screen.getByText('Ya ocurrió')).toBeInTheDocument();
    expect(screen.getByText('1 falta marcada')).toBeInTheDocument();
    expect(screen.getByText('1 inscripción pendiente venció al terminar la clase')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar falta de Rosa Huamán Torres' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Ana Quispe')).not.toBeInTheDocument();
  });

  it('marks and clears an absence', async () => {
    const { singleClassesAdmin } = setup({
      now: AFTER, admin: { signups: vi.fn(async () => ok(SIGNED)) },
    });
    await click(await screen.findByRole('button', { name: 'Marcar falta de Bruno Salas Vidal' }));
    expect(singleClassesAdmin.markAbsence).toHaveBeenCalledWith('s-b');
    await click(screen.getByRole('button', { name: 'Marcar falta de Rosa Huamán Torres' }));
    expect(singleClassesAdmin.clearAbsence).toHaveBeenCalledWith('s-r');
  });

  it('copies the names of the confirmed sign-ups', async () => {
    setup({ now: AFTER, admin: { signups: vi.fn(async () => ok(SIGNED)) } });
    const button = await screen.findByRole('button', { name: 'Copiar nombres' });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await userEvent.click(button);
    expect(writeText).toHaveBeenCalledWith('Bruno Salas Vidal\nRosa Huamán Torres');
    expect(await screen.findByText('Nombres copiados')).toBeInTheDocument();
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminSingleClassDetail on a phone', () => {
  it('puts the way back, the name of the class and "Editar" in the top bar', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    setup({ bar });

    expect(await within(bar).findByRole('heading', { level: 1, name: 'Taller de giros de salsa' })).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Volver a clases sueltas' })).toHaveAttribute('href', '/admin/single-classes');
    expect(within(bar).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Volver a clases sueltas/ })).toHaveLength(1);
  });
});
