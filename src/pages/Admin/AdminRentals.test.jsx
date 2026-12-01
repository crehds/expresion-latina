import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import { weekdayOf } from '../../shared/limaCalendar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminRentals from './AdminRentals';

// Far from today either way, so "Próximos" and "Pasados" never depend on the clock.
const FUTURE = '2099-02-03';
const PAST = '2000-03-07';
const RENTED_MONTH = '2099-03';

const RENTERS = [
  { id: 'r1', name: 'Ana Ruiz' },
  { id: 'r2', name: 'Beto Luna' },
];
const RATE = {
  id: 'rt1', roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40,
};
const rental = (id, date, startsAt, endsAt, rent, renter = RENTERS[0]) => ({
  id, roomId: 'sala-1', renterId: renter.id, renterName: renter.name, date, startsAt, endsAt, rent, note: null,
});
const payment = (id, amount, extra = {}) => ({
  id, rentalId: 'rent-future', courseId: null, month: null, amount, method: 'cash', paidOn: '2099-01-01', note: null, ...extra,
});

function setup(overrides = {}) {
  const state = {
    renters: RENTERS,
    rates: [RATE],
    rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80), rental('rent-past', PAST, '09:00', '10:00', 40, RENTERS[1])],
    payments: [],
    terms: [],
    cancelled: [],
    rented: false,
    ...overrides,
  };
  const rows = () => ({
    rooms: [{ id: 'sala-1', name: 'Sala 1' }],
    genres: [{ id: 'salsa', name: 'Salsa', position: 1 }, { id: 'tango', name: 'Tango', position: 2 }],
    teachers: [],
    teacherGenres: [],
    holidays: [],
    courses: [
      {
        id: 'c1', genre_id: 'salsa', teacher_id: null, room_id: 'sala-1', level: null, note: null, is_rented: false,
      },
      ...(state.rented ? [{
        id: 'c2', genre_id: 'tango', teacher_id: null, room_id: 'sala-1', level: null, note: null, is_rented: true,
      }] : []),
    ],
    courseCycles: [
      {
        id: 'cy1', course_id: 'c1', starts_on: '2000-01-01', ends_on: null,
      },
      ...(state.rented ? [{
        id: 'cy2', course_id: 'c2', starts_on: `${RENTED_MONTH}-01`, ends_on: `${RENTED_MONTH}-31`,
      }] : []),
    ],
    cycleSlots: [
      {
        id: 'sl1', cycle_id: 'cy1', weekday: weekdayOf(FUTURE), starts_at: '19:00:00', ends_at: '21:00:00',
      },
      ...(state.rented ? [{
        id: 'sl2', cycle_id: 'cy2', weekday: weekdayOf(`${RENTED_MONTH}-02`), starts_at: '18:00:00', ends_at: '20:00:00',
      }] : []),
    ],
    classCancellations: state.cancelled,
  });
  const ok = (data = null) => vi.fn(async () => ({ ok: true, data }));
  const services = {
    catalog: { loadCatalog: vi.fn(async () => ({ ok: true, data: rows() })) },
    rentalsAdmin: {
      listRenters: vi.fn(async () => ({ ok: true, data: state.renters })),
      listRates: vi.fn(async () => ({ ok: true, data: state.rates })),
      listRentals: vi.fn(async () => ({ ok: true, data: state.rentals })),
      listRentPayments: vi.fn(async () => ({ ok: true, data: state.payments })),
      listRentTerms: vi.fn(async () => ({ ok: true, data: state.terms })),
      createRental: ok({ id: 'new' }),
      updateRental: ok(),
      removeRental: ok(),
      addRentPayment: ok({ id: 'p-new' }),
      removeRentPayment: ok(),
      createRate: ok({ id: 'rt2' }),
      updateRate: ok(),
      removeRate: ok(),
      cancelClassDate: vi.fn(async (cancel) => {
        state.cancelled.push({
          id: 'x1', course_id: cancel.courseId, date: cancel.date, starts_at: `${cancel.startsAt}:00`,
        });
        return { ok: true, data: { id: 'x1' } };
      }),
      ...overrides.admin,
    },
  };
  render(
    <MemoryRouter>
      <BackendContext.Provider value={{ enabled: true, services }}>
        <AdminRentals />
      </BackendContext.Provider>
    </MemoryRouter>,
  );
  return services;
}

const openNewRental = async (user) => {
  await screen.findByText('Ana Ruiz');
  await user.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));
  return screen.getByRole('dialog', { name: 'Nuevo alquiler' });
};
const set = (dialog, label, value) => fireEvent.change(
  within(dialog).getByLabelText(label),
  { target: { value } },
);
const fill = (dialog, { date = FUTURE, from, to }) => {
  set(dialog, 'Fecha', date);
  set(dialog, 'Desde', from);
  set(dialog, 'Hasta', to);
};

describe('AdminRentals', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  it('is a section with a level 2 heading, listing upcoming rentals first and past ones on request', async () => {
    const user = userEvent.setup();
    setup();

    const section = await screen.findByRole('region', { name: 'Alquileres' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Alquileres' })).toBeInTheDocument();
    const table = within(section).getByRole('table', { name: 'Lista de alquileres' });
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent))
      .toEqual(['Fecha', 'Horario', 'Arrendatario', 'Alquiler', 'Estado', 'Acciones']);
    const row = within(table).getByText('Ana Ruiz').closest('tr');
    expect(row).toHaveTextContent('10:00 - 12:00');
    expect(row).toHaveTextContent('S/ 80.00');
    expect(within(table).queryByText('Beto Luna')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Pasados' }));
    expect(within(table).getByText('Beto Luna')).toBeInTheDocument();
    expect(within(table).queryByText('Ana Ruiz')).not.toBeInTheDocument();
  });

  it('says what is missing for a pending rental and "Pagado" once the payments cover it', async () => {
    setup({ payments: [payment('p1', 30)] });
    const row = (await screen.findByText('Ana Ruiz')).closest('tr');
    expect(row).toHaveTextContent('Pendiente · falta S/ 50.00');
  });

  it('shows a covered rental as paid', async () => {
    setup({ payments: [payment('p1', 50), payment('p2', 30)] });
    const row = (await screen.findByText('Ana Ruiz')).closest('tr');
    expect(row).toHaveTextContent('Pagado');
    expect(row).not.toHaveTextContent('falta');
  });

  it('groups the row actions named after the row', async () => {
    setup();
    const row = (await screen.findByText('Ana Ruiz')).closest('tr');
    expect(within(within(row).getByRole('group')).getAllByRole('button').map((b) => b.getAttribute('aria-label')))
      .toEqual(['Pagos Ana Ruiz', 'Editar Ana Ruiz', 'Eliminar Ana Ruiz']);
  });

  it('points to the renters page when nobody is registered yet', async () => {
    const user = userEvent.setup();
    setup({ renters: [], rentals: [] });
    await screen.findByRole('region', { name: 'Alquileres' });
    await user.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));

    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByRole('link', { name: 'Registra un arrendatario' })).toHaveAttribute('href', '/admin/renters');
  });

  it('offers no room select while the academy has one room', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);
    expect(within(dialog).queryByLabelText('Salón')).not.toBeInTheDocument();
  });

  it('defaults the rent to hours times the rate, following the times until the admin edits it', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '10:00', to: '12:00' });
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('80.00');
    set(dialog, 'Hasta', '13:00');
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('120.00');

    set(dialog, 'Alquiler', '100');
    set(dialog, 'Hasta', '14:00');
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('100');
  });

  it('leaves the rent empty and says so when no rate covers the block', async () => {
    const user = userEvent.setup();
    setup({ rates: [] });
    const dialog = await openNewRental(user);

    fill(dialog, { from: '10:00', to: '12:00' });
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('');
    expect(within(dialog).getByText('No hay una tarifa que cubra este horario: escribe el alquiler.')).toBeInTheDocument();
  });

  it('creates the rental with the chosen renter, room and times, then reads the list again', async () => {
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
    fill(dialog, { from: '08:00', to: '10:00' });
    set(dialog, 'Nota (opcional)', 'Ensayo');
    await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

    expect(services.rentalsAdmin.createRental).toHaveBeenCalledWith({
      roomId: 'sala-1', renterId: 'r2', date: FUTURE, startsAt: '08:00', endsAt: '10:00', rent: 80, note: 'Ensayo',
    });
    await waitFor(() => expect(services.rentalsAdmin.listRentals).toHaveBeenCalledTimes(2));
  });

  it('asks for the renter before writing', async () => {
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '08:00', to: '10:00' });
    await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Elige quién alquila.');
    expect(services.rentalsAdmin.createRental).not.toHaveBeenCalled();
  });

  it('blocks a time outside the opening hours and disables saving', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
    fill(dialog, { from: '07:00', to: '09:00' });

    expect(within(dialog).getByText(/entre las 08:00 y las 22:30/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();
  });

  it('names the class holding the slot, and cancels it so the rental fits', async () => {
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
    fill(dialog, { from: '20:00', to: '22:00' });

    expect(within(dialog).getByText('Choca con la clase de Salsa, de 19:00 a 21:00.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();

    await user.click(within(dialog).getByRole('button', { name: 'Anular esa clase' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Anular la clase de Salsa del 3 de febrero de 2099, de 19:00 a 21:00?');
    expect(services.rentalsAdmin.cancelClassDate).toHaveBeenCalledWith({ courseId: 'c1', date: FUTURE, startsAt: '19:00' });
    await waitFor(() => expect(within(dialog).queryByText(/Choca con/)).not.toBeInTheDocument());
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeEnabled();
  });

  it('keeps the class when the admin does not confirm the cancellation', async () => {
    window.confirm.mockReturnValue(false);
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '20:00', to: '22:00' });
    await user.click(within(dialog).getByRole('button', { name: 'Anular esa clase' }));

    expect(services.rentalsAdmin.cancelClassDate).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/Choca con la clase de Salsa/)).toBeInTheDocument();
  });

  it('shows a fixed message when the class cannot be cancelled', async () => {
    const user = userEvent.setup();
    setup({ admin: { cancelClassDate: vi.fn(async () => ({ ok: false, code: 'DUPLICATE', message: 'raw' })) } });
    const dialog = await openNewRental(user);

    fill(dialog, { from: '20:00', to: '22:00' });
    await user.click(within(dialog).getByRole('button', { name: 'Anular esa clase' }));

    expect(await within(dialog).findByText('Esa clase ya estaba anulada. Recarga la página.')).toBeInTheDocument();
  });

  it('names the renter and time of another rental that clashes, with no cancel button', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '11:00', to: '13:00' });

    expect(within(dialog).getByText('Choca con el alquiler de Ana Ruiz, de 10:00 a 12:00.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Anular esa clase' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();
  });

  it('lets touching ends through and edits a rental without clashing with itself', async () => {
    const user = userEvent.setup();
    const services = setup();
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Editar Ana Ruiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar Ana Ruiz' });
    expect(within(dialog).getByLabelText('Hasta')).toHaveValue('12:00');
    expect(within(dialog).queryByText(/Choca con/)).not.toBeInTheDocument();
    set(dialog, 'Hasta', '13:00');
    // The agreed rent of an existing rental never follows the times by itself.
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('80.00');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

    expect(services.rentalsAdmin.updateRental).toHaveBeenCalledWith('rent-future', {
      roomId: 'sala-1', renterId: 'r1', date: FUTURE, startsAt: '10:00', endsAt: '13:00', rent: 80, note: null,
    });
  });

  it('gives the database refusal of a clash its own message, keeping the form', async () => {
    const user = userEvent.setup();
    setup({ admin: { createRental: vi.fn(async () => ({ ok: false, code: 'OVERLAP', message: 'raw' })) } });
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
    fill(dialog, { from: '10:30', to: '11:00' });
    set(dialog, 'Fecha', '2099-02-04');
    await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

    expect(await within(dialog).findByText('Ese horario ya está ocupado por una clase o por otro alquiler.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('10:30');
  });

  it('asks before deleting a rental', async () => {
    window.confirm.mockReturnValueOnce(false);
    const user = userEvent.setup();
    const services = setup();
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Eliminar Ana Ruiz' }));
    expect(services.rentalsAdmin.removeRental).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Eliminar Ana Ruiz' }));

    expect(services.rentalsAdmin.removeRental).toHaveBeenCalledWith('rent-future');
  });

  it('shows what a rental owes in the payments panel and records a payment defaulting to what is missing', async () => {
    const user = userEvent.setup();
    const services = setup({ payments: [payment('p1', 30, { note: 'Adelanto' })] });
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Pagos Ana Ruiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    expect(within(dialog).getByText('Alquiler: S/ 80.00')).toBeInTheDocument();
    expect(within(dialog).getByText('Pagado: S/ 30.00')).toBeInTheDocument();
    expect(within(dialog).getByText('Falta: S/ 50.00')).toBeInTheDocument();
    expect(within(dialog).getByText('Estado: Pendiente')).toBeInTheDocument();
    expect(within(dialog).getByRole('row', { name: /Adelanto/ })).toHaveTextContent('Efectivo');
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('50.00');

    await user.selectOptions(within(dialog).getByLabelText('Medio'), 'qr');
    set(dialog, 'Fecha', '2099-01-02');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith({
      rentalId: 'rent-future', amount: 50, method: 'qr', paidOn: '2099-01-02', note: null,
    });
    await waitFor(() => expect(services.rentalsAdmin.listRentPayments).toHaveBeenCalledTimes(2));
  });

  it('offers the four methods and refuses an amount that is not positive', async () => {
    const user = userEvent.setup();
    const services = setup();
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Pagos Ana Ruiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    expect(within(within(dialog).getByLabelText('Medio')).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Efectivo', 'QR', 'Transferencia', 'Tarjeta']);
    set(dialog, 'Monto', '0');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('El monto debe ser mayor que cero.');
    expect(services.rentalsAdmin.addRentPayment).not.toHaveBeenCalled();
  });

  it('removes a payment after asking', async () => {
    const user = userEvent.setup();
    const services = setup({ payments: [payment('p1', 30, { note: 'Adelanto' })] });
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Pagos Ana Ruiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar pago del 1 de enero de 2099' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar este pago?');
    expect(services.rentalsAdmin.removeRentPayment).toHaveBeenCalledWith('p1');
  });

  describe('rented courses (A4)', () => {
    it('is left out when no course is rented', async () => {
      setup();
      await screen.findByText('Ana Ruiz');
      expect(screen.queryByRole('region', { name: 'Cursos alquilados' })).not.toBeInTheDocument();
    });

    it('prices each month at hours times the rate, or at the agreed monthly rent', async () => {
      setup({
        rented: true,
        terms: [],
        payments: [payment('pc', 100, { rentalId: null, courseId: 'c2', month: `${RENTED_MONTH}-01` })],
      });

      const section = await screen.findByRole('region', { name: 'Cursos alquilados' });
      const row = within(section).getByText('Marzo de 2099').closest('tr');
      // Two hours of each class date of the month, at 40 an hour, minus the 100 paid.
      const weekday = weekdayOf(`${RENTED_MONTH}-02`);
      const classes = Array.from({ length: 31 }, (_, i) => `${RENTED_MONTH}-${String(i + 1).padStart(2, '0')}`)
        .filter((date) => weekdayOf(date) === weekday).length;
      expect(row).toHaveTextContent(`${classes}S/ ${classes * 80}.00S/ 100.00Pendiente · falta S/ ${classes * 80 - 100}.00`);
      expect(within(section).getByText('Tango')).toBeInTheDocument();
    });

    it('uses the agreed monthly rent when there is one, and records a payment for the month', async () => {
      const user = userEvent.setup();
      const services = setup({ rented: true, terms: [{ courseId: 'c2', monthlyRent: 250 }] });

      const section = await screen.findByRole('region', { name: 'Cursos alquilados' });
      const row = within(section).getByText('Marzo de 2099').closest('tr');
      expect(row).toHaveTextContent('S/ 250.00');
      await user.click(within(row).getByRole('button', { name: 'Pagos Tango Marzo de 2099' }));
      const dialog = screen.getByRole('dialog', { name: 'Pagos Tango Marzo de 2099' });
      await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

      expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          courseId: 'c2', month: `${RENTED_MONTH}-01`, amount: 250, method: 'cash',
        }),
      );
    });
  });

  describe('hourly rate (S1)', () => {
    it('lists the ranges in a card and adds one', async () => {
      const user = userEvent.setup();
      const services = setup({ rates: [] });
      const card = await screen.findByRole('region', { name: 'Tarifa por hora' });
      expect(within(card).getByText('Todavía no hay una tarifa: no se puede calcular el alquiler hasta que registres una.')).toBeInTheDocument();

      await user.click(within(card).getByRole('button', { name: 'Agregar tarifa' }));
      const dialog = screen.getByRole('dialog', { name: 'Nueva tarifa' });
      set(dialog, 'Desde', '08:00');
      set(dialog, 'Hasta', '22:30');
      set(dialog, 'Precio por hora', '40');
      await user.click(within(dialog).getByRole('button', { name: 'Guardar tarifa' }));

      expect(services.rentalsAdmin.createRate).toHaveBeenCalledWith({
        roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40,
      });
    });

    it('shows the ranges, edits one and deletes one after asking', async () => {
      const user = userEvent.setup();
      const services = setup();
      const card = await screen.findByRole('region', { name: 'Tarifa por hora' });
      const row = within(card).getByText('S/ 40.00').closest('tr');
      expect(row).toHaveTextContent('08:00');
      expect(row).toHaveTextContent('22:30');

      await user.click(within(card).getByRole('button', { name: 'Editar tarifa de 08:00 a 22:30' }));
      const dialog = screen.getByRole('dialog', { name: 'Editar tarifa' });
      set(dialog, 'Precio por hora', '45');
      await user.click(within(dialog).getByRole('button', { name: 'Guardar tarifa' }));
      expect(services.rentalsAdmin.updateRate).toHaveBeenCalledWith('rt1', {
        roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 45,
      });

      await user.click(within(card).getByRole('button', { name: 'Eliminar tarifa de 08:00 a 22:30' }));
      expect(services.rentalsAdmin.removeRate).toHaveBeenCalledWith('rt1');
    });

    it('says a range that overlaps another one cannot be saved', async () => {
      const user = userEvent.setup();
      setup({ admin: { createRate: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) } });
      const card = await screen.findByRole('region', { name: 'Tarifa por hora' });

      await user.click(within(card).getByRole('button', { name: 'Agregar tarifa' }));
      const dialog = screen.getByRole('dialog', { name: 'Nueva tarifa' });
      set(dialog, 'Desde', '10:00');
      set(dialog, 'Hasta', '12:00');
      set(dialog, 'Precio por hora', '50');
      await user.click(within(dialog).getByRole('button', { name: 'Guardar tarifa' }));

      expect(await within(dialog).findByText('Ese rango se cruza con otra tarifa.')).toBeInTheDocument();
    });
  });

  it('offers a retry when the data cannot load', async () => {
    const user = userEvent.setup();
    const listRates = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
      .mockResolvedValue({ ok: true, data: [RATE] });
    setup({ admin: { listRates } });

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los alquileres.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Ana Ruiz')).toBeInTheDocument();
  });
});

describe('AdminRentals room agenda', () => {
  beforeEach(() => {
    // Wednesday 4 February 2099 in Lima: the agenda opens on the week of FUTURE (a Tuesday).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); });

  const agenda = async () => within(await screen.findByRole('region', { name: 'Agenda de la sala' }));
  const tuesday = async () => {
    const inAgenda = await agenda();
    await userEvent.click(inAgenda.getByRole('button', { name: /^Mar 3/ }));
    return within(inAgenda.getByRole('heading', { level: 4 }).parentElement);
  };

  it('shows the room agenda above the rentals, with the rental, the class and the free gaps', async () => {
    setup();

    const inAgenda = await tuesday();
    const items = inAgenda.getAllByRole('listitem').map((li) => li.textContent);
    expect(items[0]).toMatch(/08:00 - 10:00.*Libre/);
    expect(items[1]).toMatch(/10:00 - 12:00.*Ana Ruiz/);
    expect(items.some((text) => /19:00 - 21:00.*Salsa/.test(text))).toBe(true);
    const agendaRegion = screen.getByRole('region', { name: 'Agenda de la sala' });
    const list = screen.getByRole('table', { name: 'Lista de alquileres' });
    // eslint-disable-next-line no-bitwise -- compareDocumentPosition is a bit mask
    const after = agendaRegion.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(after).toBeTruthy();
  });

  it('opens "Nuevo alquiler" with the date and hours of the free gap', async () => {
    const user = userEvent.setup();
    setup();

    await user.click((await tuesday()).getAllByRole('button', { name: /^Alquilar/ })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByLabelText('Fecha')).toHaveValue(FUTURE);
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('08:00');
    expect(within(dialog).getByLabelText('Hasta')).toHaveValue('10:00');
    // The suggested rent follows the hours: 2 hours at 40.
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('80.00');
  });

  it('keeps the new rental form empty when it is opened without a gap', async () => {
    const user = userEvent.setup();
    setup();

    await user.click((await tuesday()).getAllByRole('button', { name: /^Alquilar/ })[0]);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByLabelText('Fecha')).toHaveValue('');
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('');
    expect(within(dialog).getByLabelText('Hasta')).toHaveValue('');
  });
});
