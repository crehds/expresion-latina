import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminPackages from './AdminPackages';

const ok = (data = null) => ({ ok: true, data });
const slotRow = (id, cycle, weekday) => ({
  id, cycle_id: cycle, weekday, starts_at: '19:00:00', ends_at: '20:30:00',
});
const CATALOG = {
  genres: [
    { id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }, { id: 'cumbia', name: 'Cumbia' },
  ],
  teachers: [],
  teacherGenres: [],
  rooms: [],
  holidays: [],
  courses: [],
  courseCycles: [],
  cycleSlots: [slotRow('s-1', 'y-1', 1), slotRow('s-2', 'y-1', 3), slotRow('s-3', 'y-2', 2), slotRow('s-4', 'y-3', 6)],
};
const course = (id, genreId, level) => ({
  id, genreId, teacherId: null, roomId: null, level, note: null, coursePrice: null, startsOn: '2026-12-01', endsOn: null,
});
const COURSES = [course('c-1', 'salsa', 'Principiantes'), course('c-2', 'bachata', 'Intermedio'), course('c-3', 'cumbia', 'Todos')];
const CYCLES = [
  {
    id: 'y-1', courseId: 'c-1', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 160,
  },
  {
    id: 'y-2', courseId: 'c-2', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 180,
  },
  {
    id: 'y-3', courseId: 'c-3', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 140,
  },
];
const PACKAGES = [
  {
    id: 'k-1', name: 'Salsa + Bachata', monthlyPrice: 300, courseIds: ['c-1', 'c-2'],
  },
  {
    id: 'k-2', name: 'Bachata + Cumbia', monthlyPrice: 250, courseIds: ['c-2', 'c-3'],
  },
];
const sub = (id, packageId, status) => ({
  id, packageId, status, plans: [], payments: [], expiresAt: null,
});

function setup({ admin = {} } = {}) {
  const subscriptionsAdmin = {
    listPackages: vi.fn(async () => ok(PACKAGES)),
    listDetails: vi.fn(async () => ok([sub('a', 'k-1', 'confirmed'), sub('b', 'k-1', 'rejected')])),
    savePackage: vi.fn(async () => ok({ id: 'k-9' })),
    deletePackage: vi.fn(async () => ok()),
    ...admin,
  };
  const services = {
    catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
    coursesAdmin: {
      listCourses: vi.fn(async () => ok(COURSES)),
      listCycles: vi.fn(async () => ok(CYCLES)),
    },
    subscriptionsAdmin,
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter><AdminPackages /></MemoryRouter>
    </BackendContext.Provider>,
  );
  return { subscriptionsAdmin, user: userEvent.setup() };
}

const panel = (name) => screen.findByRole('dialog', { name });
const fill = (dialog, { name, price }) => {
  if (name !== undefined) fireEvent.change(within(dialog).getByLabelText('Nombre'), { target: { value: name } });
  if (price !== undefined) fireEvent.change(within(dialog).getByLabelText('Precio al mes (S/)'), { target: { value: price } });
};

describe('AdminPackages list', () => {
  it('lists each package with its courses, its price, the sum apart and its active subscriptions', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Paquetes' })).toBeInTheDocument();
    const first = await screen.findByRole('row', { name: /Salsa \+ Bachata/ });
    expect(first).toHaveTextContent('Salsa · Principiantes');
    expect(first).toHaveTextContent('Bachata · Intermedio');
    expect(first).toHaveTextContent('S/ 300.00');
    expect(first).toHaveTextContent('Por separado: S/ 340.00');
    expect(first).toHaveTextContent('1 suscripción activa');
    expect(screen.getByRole('row', { name: /Bachata \+ Cumbia/ })).toHaveTextContent('Sin suscripciones');
    expect(screen.getByText('2 paquetes. Cada uno junta varios cursos en plan completo por un precio al mes.')).toBeInTheDocument();
    expect(screen.getByText(/Paquete personalizado/)).toBeInTheDocument();
  });

  it('says there are none, and offers to create the first', async () => {
    setup({ admin: { listPackages: vi.fn(async () => ok([])) } });
    expect(await screen.findByText(/Todavía no hay paquetes/)).toBeInTheDocument();
  });

  it('stacks the rows on a phone', async () => {
    setup();
    await screen.findByRole('row', { name: /Salsa \+ Bachata/ });
    expect(document.querySelector('.data-table--stacked')).not.toBeNull();
    const cells = within(screen.getByRole('row', { name: /Salsa \+ Bachata/ })).getAllByRole('cell');
    expect(cells.map((c) => c.getAttribute('data-label'))).toEqual(['Paquete', 'Cursos', 'Precio al mes', 'Suscripciones', 'Acciones']);
  });
});

describe('AdminPackages form', () => {
  it('creates a package from two courses and a price', async () => {
    const { user, subscriptionsAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Nuevo paquete' }));
    const dialog = await panel('Nuevo paquete');
    fill(dialog, { name: ' Salsa + Cumbia ', price: '270' });
    await user.click(within(dialog).getByRole('checkbox', { name: /Salsa · Principiantes/ }));
    await user.click(within(dialog).getByRole('checkbox', { name: /Cumbia · Todos/ }));
    expect(within(dialog).getByText('2 cursos elegidos · Por separado: S/ 300.00')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Crear paquete' }));
    await waitFor(() => expect(subscriptionsAdmin.savePackage).toHaveBeenCalledWith({
      name: 'Salsa + Cumbia', monthlyPrice: 270, courseIds: ['c-1', 'c-3'],
    }));
    await waitFor(() => expect(subscriptionsAdmin.listPackages).toHaveBeenCalledTimes(2));
  });

  it('shows every error at once and sends nothing', async () => {
    const { user, subscriptionsAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Nuevo paquete' }));
    const dialog = await panel('Nuevo paquete');
    await user.click(within(dialog).getByRole('checkbox', { name: /Salsa · Principiantes/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Crear paquete' }));
    expect(within(dialog).getByText('Escribe el nombre del paquete.')).toBeInTheDocument();
    expect(within(dialog).getByText('Elige al menos dos cursos.')).toBeInTheDocument();
    expect(within(dialog).getByText('Escribe un precio mayor que cero.')).toBeInTheDocument();
    expect(subscriptionsAdmin.savePackage).not.toHaveBeenCalled();
  });

  it('edits a package with its values filled in, and sends its id', async () => {
    const { user, subscriptionsAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Editar Salsa + Bachata' }));
    const dialog = await panel('Editar paquete');
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('Salsa + Bachata');
    expect(within(dialog).getByLabelText('Precio al mes (S/)')).toHaveValue(300);
    expect(within(dialog).getByRole('checkbox', { name: /Bachata · Intermedio/ })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: /Cumbia · Todos/ })).not.toBeChecked();
    fill(dialog, { price: '310' });
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(subscriptionsAdmin.savePackage).toHaveBeenCalledWith({
      id: 'k-1', name: 'Salsa + Bachata', monthlyPrice: 310, courseIds: ['c-1', 'c-2'],
    }));
  });

  it('keeps the panel open with the message when saving fails', async () => {
    const { user } = setup({ admin: { savePackage: vi.fn(async () => ({ ok: false, code: 'INVALID' })) } });
    await user.click(await screen.findByRole('button', { name: 'Editar Salsa + Bachata' }));
    const dialog = await panel('Editar paquete');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(dialog).findByText('Revisa los datos: alguno no es válido. Si es una solicitud, puede que ya no esté pendiente.')).toBeInTheDocument();
  });
});

describe('AdminPackages delete', () => {
  it('deletes after a confirmation and reads the list again', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { user, subscriptionsAdmin } = setup();
    const button = await screen.findByRole('button', { name: 'Eliminar Bachata + Cumbia' });
    await user.click(button);
    expect(subscriptionsAdmin.deletePackage).not.toHaveBeenCalled();
    await user.click(button);
    await waitFor(() => expect(subscriptionsAdmin.deletePackage).toHaveBeenCalledWith('k-2'));
    await waitFor(() => expect(subscriptionsAdmin.listPackages).toHaveBeenCalledTimes(2));
    confirm.mockRestore();
  });

  it('says a package with subscriptions cannot be deleted (IN_USE)', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user } = setup({ admin: { deletePackage: vi.fn(async () => ({ ok: false, code: 'IN_USE' })) } });
    await user.click(await screen.findByRole('button', { name: 'Eliminar Salsa + Bachata' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tiene suscripciones: no se puede eliminar.');
    window.confirm.mockRestore();
  });
});
