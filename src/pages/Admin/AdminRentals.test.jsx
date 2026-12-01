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

const RENTERS = [
  { id: 'r1', name: 'Ana Ruiz' },
  { id: 'r2', name: 'Beto Luna' },
];
const RATE = {
  id: 'rt1', roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40,
};
const rental = (id, date, startsAt, endsAt, rent, renter = RENTERS[0], extra = {}) => ({
  id,
  roomId: 'sala-1',
  renterId: renter.id,
  renterName: renter.name,
  date,
  startsAt,
  endsAt,
  rent,
  note: null,
  publicTitle: null,
  cancelledAt: null,
  cancelReason: null,
  ...extra,
});
// A rental that repeats, on Thursdays by default (FUTURE is a Tuesday: no class on it).
const repeating = (id, extra = {}) => ({
  id,
  roomId: 'sala-1',
  renterId: 'r2',
  renterName: 'Beto Luna',
  weekdays: [4],
  startsAt: '18:00',
  endsAt: '20:00',
  startsOn: '2099-01-01',
  endsOn: null,
  monthlyRent: null,
  publicTitle: null,
  note: null,
  cancelledFrom: null,
  cancelReason: null,
  ...extra,
});
const payment = (id, amount, extra = {}) => ({
  id, rentalId: 'rent-future', recurringRentalId: null, month: null, amount, method: 'cash', paidOn: '2099-01-01', note: null, ...extra,
});

function setup(overrides = {}) {
  const state = {
    renters: RENTERS,
    rates: [RATE],
    rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80), rental('rent-past', PAST, '09:00', '10:00', 40, RENTERS[1])],
    recurring: [],
    recurringCancellations: [],
    payments: [],
    classCancellations: [],
    rooms: [{ id: 'sala-1', name: 'Sala 1' }],
    ...overrides,
  };
  const rows = () => ({
    rooms: state.rooms,
    genres: [{ id: 'salsa', name: 'Salsa', position: 1 }, { id: 'tango', name: 'Tango', position: 2 }],
    teachers: [],
    teacherGenres: [],
    holidays: [],
    courses: [{
      id: 'c1', genre_id: 'salsa', teacher_id: null, room_id: 'sala-1', level: null, note: null,
    }],
    courseCycles: [{
      id: 'cy1', course_id: 'c1', starts_on: '2000-01-01', ends_on: null,
    }],
    cycleSlots: [{
      id: 'sl1', cycle_id: 'cy1', weekday: weekdayOf(FUTURE), starts_at: '19:00:00', ends_at: '21:00:00',
    }],
    // The public catalog's own read must not be what the admin screen trusts for cancelled classes.
    classCancellations: [],
  });
  const ok = (data = null) => vi.fn(async () => ({ ok: true, data }));
  const services = {
    catalog: { loadCatalog: vi.fn(async () => ({ ok: true, data: rows() })) },
    coursesAdmin: {
      listCancellations: vi.fn(async () => ({ ok: true, data: state.classCancellations })),
      cancelClassDate: vi.fn(async (cancel) => {
        state.classCancellations.push({
          id: 'x1', courseId: cancel.courseId, date: cancel.date, startsAt: cancel.startsAt, reason: null,
        });
        return { ok: true, data: { id: 'x1' } };
      }),
      ...overrides.courses,
    },
    rentalsAdmin: {
      listRenters: vi.fn(async () => ({ ok: true, data: state.renters })),
      listRates: vi.fn(async () => ({ ok: true, data: state.rates })),
      listRentals: vi.fn(async () => ({ ok: true, data: state.rentals })),
      listRecurringRentals: vi.fn(async () => ({ ok: true, data: state.recurring })),
      listRecurringCancellations: vi.fn(
        async () => ({ ok: true, data: state.recurringCancellations }),
      ),
      listRentPayments: vi.fn(async () => ({ ok: true, data: state.payments })),
      createRental: ok({ id: 'new' }),
      updateRental: ok(),
      removeRental: ok(),
      cancelRental: ok(),
      restoreRental: ok(),
      createRecurringRental: ok({ id: 'new-rec' }),
      updateRecurringRental: ok(),
      removeRecurringRental: ok(),
      cancelRecurringRental: ok(),
      restoreRecurringRental: ok(),
      cancelRecurringDate: ok({ id: 'rc-new' }),
      restoreRecurringDate: ok(),
      addRentPayment: ok({ id: 'p-new' }),
      removeRentPayment: ok(),
      createRate: ok({ id: 'rt2' }),
      updateRate: ok(),
      removeRate: ok(),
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
  await user.click(await screen.findByRole('button', { name: 'Nuevo alquiler' }));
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
      .toEqual(['Pagos Ana Ruiz', 'Editar Ana Ruiz', 'Cancelar alquiler Ana Ruiz', 'Eliminar Ana Ruiz']);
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
      roomId: 'sala-1', renterId: 'r2', date: FUTURE, startsAt: '08:00', endsAt: '10:00', rent: 80, note: 'Ensayo', publicTitle: null,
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
    expect(services.coursesAdmin.cancelClassDate).toHaveBeenCalledWith({ courseId: 'c1', date: FUTURE, startsAt: '19:00' });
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

    expect(services.coursesAdmin.cancelClassDate).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/Choca con la clase de Salsa/)).toBeInTheDocument();
  });

  it('shows a fixed message when the class cannot be cancelled', async () => {
    const user = userEvent.setup();
    setup({ courses: { cancelClassDate: vi.fn(async () => ({ ok: false, code: 'DUPLICATE', message: 'raw' })) } });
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
      roomId: 'sala-1', renterId: 'r1', date: FUTURE, startsAt: '10:00', endsAt: '13:00', rent: 80, note: null, publicTitle: null,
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

  describe('public text and cancelling a one-off rental (S9, S10)', () => {
    it('takes an optional public text, with a hint, and writes it trimmed', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await openNewRental(user);

      expect(within(dialog).getByText('Si lo dejas vacío, el horario público muestra "Espacio alquilado".')).toBeInTheDocument();
      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      fill(dialog, { from: '08:00', to: '10:00' });
      set(dialog, 'Texto para el horario público', '  Clase de tango ');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(services.rentalsAdmin.createRental).toHaveBeenCalledWith(
        expect.objectContaining({ publicTitle: 'Clase de tango' }),
      );
    });

    it('refuses a public text over 80 characters before writing', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await openNewRental(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      fill(dialog, { from: '08:00', to: '10:00' });
      set(dialog, 'Texto para el horario público', 'x'.repeat(81));
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(within(dialog).getByRole('alert')).toHaveTextContent('El texto del horario público admite hasta 80 caracteres.');
      expect(services.rentalsAdmin.createRental).not.toHaveBeenCalled();
    });

    it('shows a cancelled rental as "Cancelado" with its reason, owing nothing, and restores it', async () => {
      const user = userEvent.setup();
      const services = setup({
        rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80, RENTERS[0], { cancelledAt: '2099-01-01T10:00:00Z', cancelReason: 'Ruido' })],
      });
      const row = (await screen.findByText('Ana Ruiz')).closest('tr');
      expect(row).toHaveTextContent('Cancelado · Ruido');
      expect(row).not.toHaveTextContent('Pendiente');
      expect(within(row).queryByRole('button', { name: 'Cancelar alquiler Ana Ruiz' })).not.toBeInTheDocument();

      await user.click(within(row).getByRole('button', { name: 'Restaurar Ana Ruiz' }));
      expect(services.rentalsAdmin.restoreRental).toHaveBeenCalledWith('rent-future');
      await waitFor(() => expect(services.rentalsAdmin.listRentals).toHaveBeenCalledTimes(2));
    });

    it('says the room was taken meanwhile when a restore overlaps', async () => {
      const user = userEvent.setup();
      setup({
        rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80, RENTERS[0], { cancelledAt: '2099-01-01T10:00:00Z', cancelReason: null })],
        admin: { restoreRental: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) },
      });
      await user.click(await screen.findByRole('button', { name: 'Restaurar Ana Ruiz' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Ese horario ya está ocupado por una clase o por otro alquiler.');
    });

    it('asks to confirm with an optional "Motivo" before cancelling a rental', async () => {
      const user = userEvent.setup();
      const services = setup();
      await user.click(await screen.findByRole('button', { name: 'Cancelar alquiler Ana Ruiz' }));

      const dialog = screen.getByRole('dialog', { name: 'Cancelar alquiler' });
      expect(within(dialog).queryByLabelText('Desde')).not.toBeInTheDocument();
      set(dialog, 'Motivo', 'Ruido');
      await user.click(within(dialog).getByRole('button', { name: 'Confirmar cancelación' }));

      expect(services.rentalsAdmin.cancelRental).toHaveBeenCalledWith('rent-future', 'Ruido');
      await waitFor(() => expect(services.rentalsAdmin.listRentals).toHaveBeenCalledTimes(2));
    });
  });

  describe('a rental that repeats (S11)', () => {
    beforeEach(() => {
      // Wednesday 4 February 2099 in Lima.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    });
    afterEach(() => { vi.useRealTimers(); });

    const repeatDialog = async (user) => {
      const dialog = await openNewRental(user);
      await user.click(within(dialog).getByRole('switch', { name: 'Se repite cada semana' }));
      return dialog;
    };

    it('turns the form into days, a period and one time range, with its hints', async () => {
      const user = userEvent.setup();
      setup();
      const dialog = await openNewRental(user);
      expect(within(dialog).getByLabelText('Fecha')).toBeInTheDocument();
      expect(within(dialog).queryByRole('group', { name: 'Días en que se repite' })).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole('switch', { name: 'Se repite cada semana' }));

      expect(within(dialog).queryByLabelText('Fecha')).not.toBeInTheDocument();
      expect(within(dialog).getByRole('group', { name: 'Días en que se repite' })).toBeInTheDocument();
      ['Desde', 'Hasta', 'Hora de inicio', 'Hora de fin', 'Renta mensual acordada'].forEach((label) => {
        expect(within(dialog).getByLabelText(label)).toBeInTheDocument();
      });
      expect(within(dialog).getByText('Si lo dejas vacío, el alquiler sigue "Hasta nuevo aviso".')).toBeInTheDocument();
      expect(within(dialog).getByText('Si lo dejas vacío, se cobran las horas por la tarifa, según las fechas de cada mes.')).toBeInTheDocument();
    });

    it('creates the repeating rental with its days, period, hours, agreed rent and text', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Jueves' }));
      await user.click(within(dialog).getByRole('checkbox', { name: 'Martes' }));
      set(dialog, 'Desde', '2099-03-01');
      set(dialog, 'Hora de inicio', '10:00');
      set(dialog, 'Hora de fin', '12:00');
      set(dialog, 'Renta mensual acordada', '300');
      set(dialog, 'Texto para el horario público', 'Clase de tango');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(services.rentalsAdmin.createRecurringRental).toHaveBeenCalledWith({
        roomId: 'sala-1',
        renterId: 'r2',
        weekdays: [2, 4],
        startsAt: '10:00',
        endsAt: '12:00',
        startsOn: '2099-03-01',
        endsOn: null,
        monthlyRent: 300,
        publicTitle: 'Clase de tango',
        note: null,
      });
      expect(services.rentalsAdmin.createRental).not.toHaveBeenCalled();
      await waitFor(
        () => expect(services.rentalsAdmin.listRecurringRentals).toHaveBeenCalledTimes(2),
      );
    });

    it('needs a day, and an end that is not before the start', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      set(dialog, 'Desde', '2099-03-01');
      set(dialog, 'Hora de inicio', '10:00');
      set(dialog, 'Hora de fin', '12:00');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Elige al menos un día de la semana.');

      await user.click(within(dialog).getByRole('checkbox', { name: 'Jueves' }));
      set(dialog, 'Hasta', '2099-02-01');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent('La fecha final no puede ser anterior a la inicial.');
      expect(services.rentalsAdmin.createRecurringRental).not.toHaveBeenCalled();
    });

    it('shows the first clash of the next eight weeks with its date, even on a cancelled class date, and offers no "Anular esa clase"', async () => {
      const user = userEvent.setup();
      // The class of Tuesday 10 February is cancelled; a repeating rental never takes its place.
      const services = setup({
        classCancellations: [{
          id: 'x9', courseId: 'c1', date: '2099-02-10', startsAt: '19:00', reason: null,
        }],
      });
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Martes' }));
      set(dialog, 'Desde', '2099-02-01');
      set(dialog, 'Hora de inicio', '19:00');
      set(dialog, 'Hora de fin', '20:00');

      expect(within(dialog).getByText('10 de febrero de 2099: Choca con la clase de Salsa, de 19:00 a 21:00.')).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: 'Anular esa clase' })).not.toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();
      expect(services.rentalsAdmin.createRecurringRental).not.toHaveBeenCalled();
    });

    it('shows a clash with another repeating rental, and with an end date no clash beyond it', async () => {
      const user = userEvent.setup();
      setup({ recurring: [repeating('rr1', { weekdays: [4], startsAt: '18:00', endsAt: '20:00' })] });
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Jueves' }));
      set(dialog, 'Desde', '2099-02-01');
      set(dialog, 'Hora de inicio', '19:00');
      set(dialog, 'Hora de fin', '21:00');
      expect(within(dialog).getByText('5 de febrero de 2099: Choca con el alquiler de Beto Luna, de 18:00 a 20:00.')).toBeInTheDocument();

      // Ending on 4 February leaves no Thursday to check.
      set(dialog, 'Hasta', '2099-02-04');
      expect(within(dialog).queryByText(/Choca con/)).not.toBeInTheDocument();
    });

    it('gives the database refusal its own message, keeping the form', async () => {
      const user = userEvent.setup();
      setup({ admin: { createRecurringRental: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) } });
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Lunes' }));
      set(dialog, 'Desde', '2099-03-01');
      set(dialog, 'Hora de inicio', '09:00');
      set(dialog, 'Hora de fin', '10:00');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(await within(dialog).findByText('Ese horario ya está ocupado por una clase o por otro alquiler.')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Hora de inicio')).toHaveValue('09:00');
    });

    it('keeps the kind of rental when editing: no switch, and the repeating fields filled', async () => {
      const user = userEvent.setup();
      const services = setup({ recurring: [repeating('rr1', { publicTitle: 'Clase de tango', monthlyRent: 250 })] });
      await user.click(await screen.findByRole('button', { name: 'Editar Beto Luna (se repite)' }));

      const dialog = screen.getByRole('dialog', { name: 'Editar Beto Luna (se repite)' });
      expect(within(dialog).queryByRole('switch')).not.toBeInTheDocument();
      expect(within(dialog).getByRole('checkbox', { name: 'Jueves' })).toBeChecked();
      expect(within(dialog).getByLabelText('Renta mensual acordada')).toHaveValue('250.00');
      expect(within(dialog).getByLabelText('Texto para el horario público')).toHaveValue('Clase de tango');
      set(dialog, 'Hasta', '2099-06-30');
      await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

      expect(services.rentalsAdmin.updateRecurringRental).toHaveBeenCalledWith('rr1', {
        roomId: 'sala-1',
        renterId: 'r2',
        weekdays: [4],
        startsAt: '18:00',
        endsAt: '20:00',
        startsOn: '2099-01-01',
        endsOn: '2099-06-30',
        monthlyRent: 250,
        publicTitle: 'Clase de tango',
        note: null,
      });
    });

    it('lets a one-off rental take a cancelled date of a repeating rental, but not a standing one', async () => {
      const user = userEvent.setup();
      setup({
        recurring: [repeating('rr1', { weekdays: [4], startsAt: '18:00', endsAt: '20:00' })],
        recurringCancellations: [{
          id: 'rc1', recurringRentalId: 'rr1', date: '2099-02-12', reason: null,
        }],
      });
      const dialog = await openNewRental(user);
      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');

      fill(dialog, { date: '2099-02-12', from: '18:00', to: '19:00' });
      expect(within(dialog).queryByText(/Choca con/)).not.toBeInTheDocument();
      set(dialog, 'Fecha', '2099-02-19');
      expect(within(dialog).getByText('Choca con el alquiler de Beto Luna, de 18:00 a 20:00.')).toBeInTheDocument();
    });

    describe('the section', () => {
      const recurring = () => [
        repeating('rr1', { publicTitle: 'Clase de tango' }),
      ];
      const cancellations = [{
        id: 'rc1', recurringRentalId: 'rr1', date: '2099-02-12', reason: 'Feriado',
      }];
      const section = async () => within(await screen.findByRole('region', { name: 'Alquileres que se repiten' }));

      it('says who rents, the days and hours, the period and the public text', async () => {
        setup({
          recurring: [...recurring(), repeating('rr2', {
            renterId: 'r1', renterName: 'Ana Ruiz', weekdays: [1, 3], endsOn: '2099-04-30',
          })],
        });
        const inSection = await section();

        const first = inSection.getByRole('heading', { level: 4, name: 'Beto Luna (se repite)' }).closest('article');
        expect(first).toHaveTextContent('Jueves');
        expect(first).toHaveTextContent('18:00 - 20:00');
        expect(first).toHaveTextContent('Desde 1 de enero de 2099 · Hasta nuevo aviso');
        expect(first).toHaveTextContent('Clase de tango');
        const second = inSection.getByRole('heading', { level: 4, name: 'Ana Ruiz (se repite)' }).closest('article');
        expect(second).toHaveTextContent('Lunes, Miércoles');
        expect(second).toHaveTextContent('Desde 1 de enero de 2099 hasta 30 de abril de 2099');
        expect(second).toHaveTextContent('Espacio alquilado');
      });

      it('lists its months to the end of next month, priced by the dates left standing', async () => {
        setup({
          recurring: recurring(),
          recurringCancellations: cancellations,
          payments: [payment('pj', 100, { rentalId: null, recurringRentalId: 'rr1', month: '2099-01-01' })],
        });
        const inSection = await section();
        const table = inSection.getByRole('table', { name: 'Meses de Beto Luna (se repite)' });

        // January: 5 Thursdays x 2 h x 40; February: 4 Thursdays minus the cancelled one; March: 4.
        expect(within(table).getByText('Enero de 2099').closest('tr'))
          .toHaveTextContent('5S/ 400.00S/ 100.00Pendiente · falta S/ 300.00');
        expect(within(table).getByText('Febrero de 2099').closest('tr'))
          .toHaveTextContent('3S/ 240.00S/ 0.00Pendiente · falta S/ 240.00');
        expect(within(table).getByText('Marzo de 2099').closest('tr')).toHaveTextContent('4S/ 320.00');
        expect(within(table).queryByText('Abril de 2099')).not.toBeInTheDocument();
      });

      it('records the payment of a month against the repeating rental', async () => {
        const user = userEvent.setup();
        const services = setup({ recurring: [repeating('rr1', { monthlyRent: 250 })] });
        const inSection = await section();

        await user.click(inSection.getByRole('button', { name: 'Pagos Beto Luna (se repite) Marzo de 2099' }));
        const dialog = screen.getByRole('dialog', { name: 'Pagos Beto Luna (se repite) Marzo de 2099' });
        await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

        expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith(
          expect.objectContaining({
            recurringRentalId: 'rr1', month: '2099-03-01', amount: 250, method: 'cash',
          }),
        );
        expect(services.rentalsAdmin.addRentPayment.mock.calls[0][0]).not.toHaveProperty('courseId');
      });

      it('lists the dates of the next eight weeks and cancels one with an optional reason', async () => {
        const user = userEvent.setup();
        const services = setup({ recurring: recurring(), recurringCancellations: cancellations });
        const inSection = await section();
        const table = inSection.getByRole('table', { name: 'Próximas fechas de Beto Luna (se repite)' });

        // 5 February to 26 March: eight Thursdays.
        expect(within(table).getAllByRole('row')).toHaveLength(1 + 8);
        await user.click(within(table).getByRole('button', { name: 'Cancelar fecha 5 de febrero de 2099' }));
        const dialog = screen.getByRole('dialog', { name: 'Cancelar fecha' });
        set(dialog, 'Motivo', 'Lluvia');
        await user.click(within(dialog).getByRole('button', { name: 'Confirmar cancelación' }));

        expect(services.rentalsAdmin.cancelRecurringDate).toHaveBeenCalledWith({
          recurringRentalId: 'rr1', date: '2099-02-05', reason: 'Lluvia',
        });
        await waitFor(
          () => expect(services.rentalsAdmin.listRecurringCancellations).toHaveBeenCalledTimes(2),
        );
      });

      it('shows a cancelled date with its reason and restores it', async () => {
        const user = userEvent.setup();
        const services = setup({ recurring: recurring(), recurringCancellations: cancellations });
        const inSection = await section();

        const row = inSection.getByText('12 de febrero de 2099').closest('tr');
        expect(row).toHaveTextContent('Feriado');
        await user.click(within(row).getByRole('button', { name: 'Restaurar fecha 12 de febrero de 2099' }));

        expect(services.rentalsAdmin.restoreRecurringDate).toHaveBeenCalledWith('rc1');
      });

      it('cancels the rental from a date, today by default, with an optional reason', async () => {
        const user = userEvent.setup();
        const services = setup({ recurring: recurring() });
        const inSection = await section();

        await user.click(inSection.getByRole('button', { name: 'Cancelar alquiler Beto Luna (se repite)' }));
        const dialog = screen.getByRole('dialog', { name: 'Cancelar alquiler' });
        expect(within(dialog).getByLabelText('Desde')).toHaveValue('2099-02-04');
        set(dialog, 'Desde', '2099-03-01');
        set(dialog, 'Motivo', 'Reglas');
        await user.click(within(dialog).getByRole('button', { name: 'Confirmar cancelación' }));

        expect(services.rentalsAdmin.cancelRecurringRental).toHaveBeenCalledWith('rr1', { from: '2099-03-01', reason: 'Reglas' });
      });

      it('shows a cancelled rental from its date with its reason, restores it, and deletes it after asking', async () => {
        const user = userEvent.setup();
        window.confirm.mockReturnValueOnce(false);
        const services = setup({
          recurring: [repeating('rr1', { cancelledFrom: '2099-02-20', cancelReason: 'Reglas' })],
        });
        const inSection = await section();

        const article = inSection.getByRole('heading', { level: 4, name: 'Beto Luna (se repite)' }).closest('article');
        expect(article).toHaveTextContent('Cancelado desde 20 de febrero de 2099 · Reglas');
        expect(within(article).queryByRole('button', { name: /^Cancelar alquiler/ })).not.toBeInTheDocument();

        await user.click(within(article).getByRole('button', { name: 'Eliminar Beto Luna (se repite)' }));
        expect(services.rentalsAdmin.removeRecurringRental).not.toHaveBeenCalled();
        await user.click(within(article).getByRole('button', { name: 'Eliminar Beto Luna (se repite)' }));
        expect(services.rentalsAdmin.removeRecurringRental).toHaveBeenCalledWith('rr1');

        await user.click(within(article).getByRole('button', { name: 'Restaurar Beto Luna (se repite)' }));
        expect(services.rentalsAdmin.restoreRecurringRental).toHaveBeenCalledWith('rr1');
      });

      it('says so when no rental repeats', async () => {
        setup();
        expect(await section()).toBeDefined();
        expect(screen.getByText('Todavía no hay alquileres que se repitan.')).toBeInTheDocument();
        expect(screen.queryByRole('region', { name: 'Cursos alquilados' })).not.toBeInTheDocument();
      });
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

    it('lets the admin choose the room of the rate when there is more than one', async () => {
      const user = userEvent.setup();
      const services = setup({ rooms: [{ id: 'sala-1', name: 'Sala 1' }, { id: 'sala-2', name: 'Sala 2' }] });
      const card = await screen.findByRole('region', { name: 'Tarifa por hora' });

      await user.click(within(card).getByRole('button', { name: 'Agregar tarifa' }));
      const dialog = screen.getByRole('dialog', { name: 'Nueva tarifa' });
      await user.selectOptions(within(dialog).getByLabelText('Salón'), 'sala-2');
      set(dialog, 'Desde', '08:00');
      set(dialog, 'Hasta', '22:30');
      set(dialog, 'Precio por hora', '55');
      await user.click(within(dialog).getByRole('button', { name: 'Guardar tarifa' }));

      expect(services.rentalsAdmin.createRate).toHaveBeenCalledWith({
        roomId: 'sala-2', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 55,
      });
      expect(within(card).getByRole('columnheader', { name: 'Salón' })).toBeInTheDocument();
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
  const dayOf = async (name) => {
    const inAgenda = await agenda();
    await userEvent.click(inAgenda.getByRole('button', { name }));
    return within(inAgenda.getByRole('heading', { level: 4 }).parentElement);
  };
  const tuesday = () => dayOf(/^Mar 3/);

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

    // Thursday 5 February, a day with no class: the whole opening hours are free.
    await user.click((await dayOf(/^Jue 5/)).getAllByRole('button', { name: /^Alquilar/ })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByLabelText('Fecha')).toHaveValue('2099-02-05');
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('08:00');
    expect(within(dialog).getByLabelText('Hasta')).toHaveValue('22:30');
    // The suggested rent follows the hours: 14 h 30 min at 40.
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('580.00');
  });

  it('keeps the new rental form empty when it is opened without a gap', async () => {
    const user = userEvent.setup();
    setup();

    await user.click((await dayOf(/^Jue 5/)).getAllByRole('button', { name: /^Alquilar/ })[0]);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByLabelText('Fecha')).toHaveValue('');
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('');
    expect(within(dialog).getByLabelText('Hasta')).toHaveValue('');
  });

  it('shows the occurrences of repeating rentals as rentals, leaving cancelled dates and cancelled rentals out', async () => {
    const user = userEvent.setup();
    setup({
      recurring: [repeating('rr1')],
      recurringCancellations: [{
        id: 'rc1', recurringRentalId: 'rr1', date: '2099-02-12', reason: null,
      }],
      rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80, RENTERS[0], { cancelledAt: '2099-02-01T10:00:00Z', cancelReason: null })],
    });
    const inAgenda = await agenda();

    await user.click(inAgenda.getByRole('button', { name: /^Jue 5/ }));
    expect(inAgenda.getAllByRole('listitem').map((li) => li.textContent).some((text) => /18:00 - 20:00.*Alquiler · Beto Luna/.test(text))).toBe(true);

    // The cancelled rental of Tuesday 3 frees its hours.
    await user.click(inAgenda.getByRole('button', { name: /^Mar 3/ }));
    expect(inAgenda.queryByText(/Alquiler · Ana Ruiz/)).not.toBeInTheDocument();

    // Next week, the cancelled Thursday has no rental.
    await user.click(inAgenda.getByRole('button', { name: 'Semana siguiente' }));
    await user.click(inAgenda.getByRole('button', { name: /^Jue 12/ }));
    expect(inAgenda.queryByText(/Alquiler · Beto Luna/)).not.toBeInTheDocument();
  });

  it('offers "Alquilar" on no gap of a day before today, and on today', async () => {
    const user = userEvent.setup();
    setup();
    const inAgenda = await agenda();

    await user.click(inAgenda.getByRole('button', { name: /^Lun 2/ }));
    expect(inAgenda.getByText('Libre')).toBeInTheDocument();
    expect(inAgenda.queryByRole('button', { name: /^Alquilar/ })).not.toBeInTheDocument();

    await user.click(inAgenda.getByRole('button', { name: /^Mié 4/ }));
    expect(inAgenda.getAllByRole('button', { name: /^Alquilar/ }).length).toBeGreaterThan(0);
  });
});
