import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminSingleClasses from './AdminSingleClasses';

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  teachers: [{ id: 't-1', name: 'Valeria Montoya Ríos' }],
  holidays: [{ day: '2026-12-08', name: 'Inmaculada Concepción' }],
};
const klass = (id, name, extra = {}) => ({
  id,
  name,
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
  cancelledAt: null,
  cancelReason: null,
  postponements: [],
  owed: 0,
  ...extra,
});
const UPCOMING = [
  klass('c-1', 'Taller de giros de salsa'),
  klass('c-2', 'Bachata: clase abierta', {
    places: 15, taken: 15, confirmed: 15, pending: 0,
  }),
];
const PAST = [klass('c-3', 'Salsa: clase abierta', { day: '2026-11-28', pending: 0, attended: 11 })];

function DetailStub() {
  const { state } = useLocation();
  return <p data-testid="detail-state">{JSON.stringify(state?.back ?? null)}</p>;
}

function setup({ admin = {} } = {}) {
  const singleClassesAdmin = {
    list: vi.fn(async (view) => ok(view === 'past' ? PAST : UPCOMING)),
    clashes: vi.fn(async () => ok([])),
    save: vi.fn(async () => ok({ id: 'c-9' })),
    ...admin,
  };
  const services = {
    singleClassesAdmin,
    catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={['/admin/single-classes']}>
        <Routes>
          <Route path="/admin/single-classes" element={<AdminSingleClasses />} />
          <Route path="/admin/single-classes/:classId" element={<DetailStub />} />
        </Routes>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return singleClassesAdmin;
}

const panel = () => screen.getByRole('dialog', { name: 'Nueva clase suelta' });

async function fill(user, values) {
  const form = screen.getByRole('form', { name: 'Nueva clase suelta' });
  const field = (label) => form.querySelector(`[data-field="${label}"]`);
  await user.type(field('name'), values.name ?? 'Taller');
  await user.selectOptions(field('genreId'), 'salsa');
  await user.selectOptions(field('teacherId'), 't-1');
  await user.type(field('day'), values.day ?? '2026-12-12');
  await user.type(field('startsAt'), values.startsAt ?? '19:00');
  await user.type(field('endsAt'), values.endsAt ?? '21:00');
  await user.type(field('price'), '35');
  await user.type(field('places'), '20');
}

describe('AdminSingleClasses', () => {
  it('lists the next classes with their counts, and the past ones in the other tab', async () => {
    const user = userEvent.setup();
    setup();
    expect(await screen.findByRole('radio', { name: 'Próximas (2)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Pasadas (1)' })).toBeInTheDocument();
    expect(screen.getByText('Taller de giros de salsa')).toBeInTheDocument();
    expect(screen.getByText('18 de 20')).toBeInTheDocument();
    expect(screen.getByText('Quedan 2 lugares')).toBeInTheDocument();
    expect(screen.getByText('6 pendientes')).toBeInTheDocument();
    expect(screen.getByText('Llena')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Pasadas (1)' }));
    expect(screen.getByText('Salsa: clase abierta')).toBeInTheDocument();
    expect(screen.getByText('11 vinieron')).toBeInTheDocument();
    expect(screen.getByText('de 20 lugares')).toBeInTheDocument();
    expect(screen.queryByText('Taller de giros de salsa')).not.toBeInTheDocument();
  });

  it('says that a class was cancelled instead of its places', async () => {
    setup({
      admin: {
        list: vi.fn(async (view) => ok(view === 'past'
          ? []
          : [klass('c-1', 'Taller de giros de salsa', { cancelledAt: '2026-12-03T15:00:00Z' })])),
      },
    });
    const row = within(await screen.findByRole('row', { name: /Taller de giros de salsa/ }));
    expect(row.getByText('Anulada')).toBeInTheDocument();
    expect(row.queryByText('18 de 20')).not.toBeInTheDocument();
  });

  it('opens the class carrying where it came from', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('link', { name: 'Abrir Taller de giros de salsa' }));
    expect(JSON.parse(screen.getByTestId('detail-state').textContent)).toEqual({
      to: '/admin/single-classes', label: 'Volver a clases sueltas',
    });
  });

  it('shows every error at once for an empty panel and saves nothing', async () => {
    const user = userEvent.setup();
    const admin = setup();
    await user.click(await screen.findByRole('button', { name: 'Nueva clase suelta' }));
    await user.click(screen.getByRole('button', { name: 'Crear clase suelta' }));
    [
      'Escribe el nombre de la clase.', 'Elige el género.', 'Elige quién da la clase.',
      'Elige la fecha de la clase.', 'Elige la hora de inicio.', 'Elige la hora de fin.',
      'Escribe el precio como un monto mayor que cero.',
      'Escribe cuántos lugares hay, de 1 en adelante.',
    ].forEach((message) => expect(within(panel()).getByText(message)).toBeInTheDocument());
    expect(admin.save).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nombre de la clase')).toHaveFocus();
  });

  it('warns about a holiday and still creates the class', async () => {
    const user = userEvent.setup();
    const admin = setup();
    await user.click(await screen.findByRole('button', { name: 'Nueva clase suelta' }));
    await fill(user, { day: '2026-12-08' });
    expect(screen.getByText(
      'El martes 8 de diciembre es feriado (Inmaculada Concepción). La clase caería en un feriado.',
    )).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Crear clase suelta' }));
    expect(admin.save).toHaveBeenCalledWith({
      id: undefined,
      name: 'Taller',
      genreId: 'salsa',
      teacherId: 't-1',
      day: '2026-12-08',
      startsAt: '19:00',
      endsAt: '21:00',
      price: 35,
      places: 20,
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Nueva clase suelta' })).not.toBeInTheDocument());
    expect(admin.list).toHaveBeenCalledTimes(4);
  });

  it('blocks the button with the clash it finds', async () => {
    const user = userEvent.setup();
    const admin = setup({
      admin: {
        clashes: vi.fn(async () => ok([{
          kind: 'course', label: 'Salsa · Principiantes', startsAt: '19:00', endsAt: '20:30',
        }])),
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Nueva clase suelta' }));
    await fill(user, {});
    expect(await screen.findByText('Choca con la clase de Salsa · Principiantes, de 19:00 a 20:30.'))
      .toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear clase suelta' })).toBeDisabled();
    expect(screen.getByText('Resuelve el choque para crearla.')).toBeInTheDocument();
    expect(admin.save).not.toHaveBeenCalled();
  });

  it('says the same clash when the save is refused for the room (23P01)', async () => {
    const user = userEvent.setup();
    const clash = {
      kind: 'rental', label: 'Alquiler', startsAt: '19:00', endsAt: '20:00',
    };
    const clashes = vi.fn()
      .mockResolvedValueOnce(ok([]))
      .mockResolvedValue(ok([clash]));
    setup({ admin: { clashes, save: vi.fn(async () => fail('OVERLAP')) } });
    await user.click(await screen.findByRole('button', { name: 'Nueva clase suelta' }));
    await fill(user, {});
    await user.click(screen.getByRole('button', { name: 'Crear clase suelta' }));
    expect(await screen.findByText('Choca con un alquiler, de 19:00 a 20:00.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear clase suelta' })).toBeDisabled();
  });
});
