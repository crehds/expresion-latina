import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  FUTURE, RATE, RENTERS, payment, renderRentals, rental, repeating, set,
} from './AdminRentals.testUtils';

// Lista: the rentals with their payments and actions, and under them the repeating rentals.
const setup = (overrides) => renderRentals('/admin/rentals/list', overrides);

describe('Lista (/admin/rentals/list)', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  // The row's one action opens the detail; its buttons reach the shared panels.
  const inDetail = async (user, row, button) => {
    await user.click(await screen.findByRole('button', { name: `Ver ${row}` }));
    const detail = await screen.findByRole('dialog');
    await user.click(within(detail).getByRole('button', { name: button }));
  };

  it('is a section with a level 2 heading, one row per rental, upcoming first and past ones on request', async () => {
    const user = userEvent.setup();
    setup();

    const section = await screen.findByRole('region', { name: 'Lista' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Lista' })).toBeInTheDocument();
    const table = within(section).getByRole('table', { name: 'Lista de alquileres' });
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent))
      .toEqual(['Arrendatario', 'Cuándo', 'Alquiler', 'Estado', 'Acciones']);
    const row = within(table).getByText('Ana Ruiz').closest('tr');
    expect(row).toHaveTextContent('3 de febrero de 2099');
    expect(row).toHaveTextContent('10:00–12:00');
    expect(row).toHaveTextContent('S/ 80.00');
    expect(row).toHaveTextContent('Debe S/ 80.00');
    expect(within(table).queryByText('Beto Luna')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Pasados' }));
    expect(within(table).getByText('Beto Luna')).toBeInTheDocument();
    expect(within(table).queryByText('Ana Ruiz')).not.toBeInTheDocument();
  });

  it('says what a rental owes and "Pagado" once the payments cover it', async () => {
    setup({ payments: [payment('p1', 30)] });
    expect((await screen.findByText('Ana Ruiz')).closest('tr')).toHaveTextContent('Debe S/ 50.00');
  });

  it('shows a covered rental as paid', async () => {
    setup({ payments: [payment('p1', 50), payment('p2', 30)] });
    const row = (await screen.findByText('Ana Ruiz')).closest('tr');
    expect(row).toHaveTextContent('Pagado');
    expect(row).not.toHaveTextContent('Debe');
  });

  it('says an overpaid rental with the extra, in the list and in the payments panel', async () => {
    const user = userEvent.setup();
    setup({ payments: [payment('p1', 130)] });
    expect((await screen.findByText('Ana Ruiz')).closest('tr')).toHaveTextContent('Pagado de más: S/ 50.00');

    await inDetail(user, 'Ana Ruiz', 'Pagos Ana Ruiz');
    const dialog = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    expect(within(dialog).getByText('Pagado de más: S/ 50.00')).toBeInTheDocument();
  });

  it('gives each row one action, "Ver", named after its row', async () => {
    setup();
    const row = (await screen.findByText('Ana Ruiz')).closest('tr');
    expect(within(row).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Ver Ana Ruiz']);
  });

  it('opens the detail of a single rental from its row', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('button', { name: 'Ver Ana Ruiz' }));
    const detail = await screen.findByRole('dialog');
    expect(within(detail).getByRole('button', { name: 'Pagos Ana Ruiz' })).toBeInTheDocument();
  });

  it('is not the old page: no section for the repeating rentals', async () => {
    setup({ recurring: [repeating('rr1')] });
    await screen.findByText('Beto Luna');
    expect(screen.queryByRole('region', { name: 'Alquileres que se repiten' })).not.toBeInTheDocument();
  });

  it('shows the "Mostrar alquileres" switch and "Nuevo alquiler" opens the empty form', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('Ana Ruiz');
    expect(screen.getByRole('radio', { name: 'Próximos' })).toBeChecked();
    // It creates a rental: on a phone the bar draws it as the "+" square.
    expect(screen.getByRole('button', { name: 'Nuevo alquiler' })).toHaveAttribute('data-creates');
    await user.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));
    expect(screen.getByRole('dialog', { name: 'Nuevo alquiler' })).toBeInTheDocument();
  });

  it('lets touching ends through and edits a rental, from its detail, without clashing with itself', async () => {
    const user = userEvent.setup();
    const services = setup();
    await inDetail(user, 'Ana Ruiz', 'Editar');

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

  it('shows what a rental owes in the payments panel and records a payment defaulting to what is missing', async () => {
    const user = userEvent.setup();
    const services = setup({ payments: [payment('p1', 30, { note: 'Adelanto' })] });
    await inDetail(user, 'Ana Ruiz', 'Pagos Ana Ruiz');

    const dialog = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    expect(within(dialog).getByText('Falta', { selector: 'dt' }).closest('div')).toHaveTextContent('S/ 50.00');
    expect(within(dialog).getByText('Pendiente')).toBeInTheDocument();
    expect(within(dialog).getByText('1 ene 2099 · Efectivo · Adelanto')).toBeInTheDocument();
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
    await inDetail(user, 'Ana Ruiz', 'Pagos Ana Ruiz');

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
    await inDetail(user, 'Ana Ruiz', 'Pagos Ana Ruiz');

    const dialog = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar pago del 1 ene 2099' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar este pago?');
    expect(services.rentalsAdmin.removeRentPayment).toHaveBeenCalledWith('p1');
  });

  describe('a cancelled one-off rental', () => {
    const cancelled = { cancelledAt: '2099-01-01T10:00:00Z', cancelReason: 'Ruido' };

    it('shows "Cancelado" with its reason, owing nothing', async () => {
      setup({ rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80, RENTERS[0], cancelled)] });
      const row = (await screen.findByText('Ana Ruiz')).closest('tr');
      expect(row).toHaveTextContent('Cancelado · Ruido');
      expect(row).not.toHaveTextContent('Debe');
    });

    it('says the room was taken meanwhile when a restore overlaps, on the page', async () => {
      const user = userEvent.setup();
      setup({
        rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80, RENTERS[0], { ...cancelled, cancelReason: null })],
        admin: { restoreRental: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) },
      });
      await inDetail(user, 'Ana Ruiz', 'Restaurar');

      expect(await screen.findByRole('alert')).toHaveTextContent('Ese horario ya está ocupado por una clase o por otro alquiler.');
    });
  });

  describe('a rental that repeats', () => {
    beforeEach(() => {
      // Wednesday 4 February 2099 in Lima.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    });
    afterEach(() => { vi.useRealTimers(); });

    const recurring = (extra) => repeating('rr1', {
      weekdays: [4, 5], startsAt: '15:00', endsAt: '17:00', ...extra,
    });

    it('is one row: who, "Cada semana", when in words, the month rent and the month state', async () => {
      setup({ recurring: [recurring()] });
      const row = (await screen.findByText('Beto Luna')).closest('tr');

      expect(row).toHaveTextContent('Cada semana');
      expect(row).toHaveTextContent('Jueves y viernes, 15:00–17:00');
      // February 2099: eight dates of two hours at S/ 40.
      expect(row).toHaveTextContent('S/ 640.00');
      expect(row).toHaveTextContent('Febrero debe S/ 640.00');
      expect(screen.getAllByRole('row')).toHaveLength(1 + 1);
    });

    it('says the agreed monthly rent as agreed and the month as paid', async () => {
      setup({
        recurring: [recurring({ monthlyRent: 250 })],
        payments: [payment('pf', 250, { rentalId: null, recurringRentalId: 'rr1', month: '2099-02-01' })],
      });
      const row = (await screen.findByText('Beto Luna')).closest('tr');
      expect(row).toHaveTextContent('S/ 250.00 al mes, acordado');
      expect(row).toHaveTextContent('Febrero pagado');
    });

    it('is under "Próximos" while it has dates and under "Pasados" once it has none', async () => {
      const user = userEvent.setup();
      setup({ recurring: [recurring(), recurring({ endsOn: '2099-01-31' })].map((r, i) => ({ ...r, id: `rr${i}`, renterName: i ? 'Ana Ruiz' : 'Beto Luna' })), rentals: [] });
      await screen.findByText('Beto Luna');
      expect(screen.queryByText('Ana Ruiz')).not.toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: 'Pasados' }));
      expect(screen.getByText('Ana Ruiz')).toBeInTheDocument();
      expect(screen.queryByText('Beto Luna')).not.toBeInTheDocument();
    });

    it('opens the detail of the repeating rental from its row', async () => {
      const user = userEvent.setup();
      setup({ recurring: [recurring()] });
      await user.click(await screen.findByRole('button', { name: 'Ver Beto Luna (se repite)' }));
      const detail = await screen.findByRole('dialog');
      expect(within(detail).getByText('Se repite cada semana')).toBeInTheDocument();
    });

    it('keeps the kind of rental when editing from its detail: no switch, and the repeating fields filled', async () => {
      const user = userEvent.setup();
      const services = setup({ recurring: [repeating('rr1', { publicTitle: 'Clase de tango', monthlyRent: 250 })] });
      await inDetail(user, 'Beto Luna (se repite)', 'Editar');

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

    it('records the payment of a month against the repeating rental, from its detail', async () => {
      const user = userEvent.setup();
      const services = setup({ recurring: [repeating('rr1', { monthlyRent: 250 })] });
      await inDetail(user, 'Beto Luna (se repite)', 'Pagos Beto Luna (se repite) Marzo de 2099');

      const dialog = screen.getByRole('dialog', { name: 'Pagos Beto Luna' });
      await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

      expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          recurringRentalId: 'rr1', month: '2099-03-01', amount: 250, method: 'cash',
        }),
      );
      expect(services.rentalsAdmin.addRentPayment.mock.calls[0][0]).not.toHaveProperty('courseId');
    });
  });

  describe('on a phone and in its states', () => {
    it('stacks the table into cards below 900 px', async () => {
      setup();
      const table = await screen.findByRole('table', { name: 'Lista de alquileres' });
      expect(table.closest('.data-table')).toHaveClass('data-table--stacked');
    });

    it('shows the loading text with placeholder rows while the first read runs', () => {
      setup({ admin: { listRentals: vi.fn(() => new Promise(() => {})) } });
      expect(screen.getByRole('status')).toHaveTextContent('Cargando…');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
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

    it('says there is nothing to list and offers "Nuevo alquiler" as a secondary action', async () => {
      const user = userEvent.setup();
      setup({ rentals: [], recurring: [] });
      expect(await screen.findByText('No hay alquileres en esta lista.')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();

      const [header, inState] = screen.getAllByRole('button', { name: 'Nuevo alquiler' });
      expect(header).toHaveClass('button--primary');
      expect(inState).toHaveClass('button--secondary');
      await user.click(inState);
      expect(screen.getByRole('dialog', { name: 'Nuevo alquiler' })).toBeInTheDocument();
    });
  });
});

// The payments panel, as the mockups draw it: title and subtitle, "Cuánto falta", the payments,
// the form, and the bar. Phone by default (the matchMedia stub says narrow), desktop on request.
describe('the payments panel', () => {
  const wide = () => {
    window.matchMedia = vi.fn((query) => ({
      matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {},
    }));
  };
  const paymentsOf = async (user, row, button) => {
    await user.click(await screen.findByRole('button', { name: `Ver ${row}` }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: button }));
  };
  const tile = (dialog, label) => within(dialog).getByText(label, { selector: 'dt' }).closest('div');
  const single = async (payments, user = userEvent.setup()) => {
    const services = setup({ payments });
    await paymentsOf(user, 'Ana Ruiz', 'Pagos Ana Ruiz');
    return { user, services, dialog: screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' }) };
  };

  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); delete window.matchMedia; });

  it('titles a single rental with its renter and says when and what it costs', async () => {
    const { dialog } = await single([]);
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Pagos Ana Ruiz' })).toBeInTheDocument();
    // Raw text: the price keeps "S/" and its amount on one line (a no-break space), as the
    // mockups write hours with an en dash.
    expect(within(dialog).getByText(/^3 de febrero de 2099/).textContent)
      .toBe('3 de febrero de 2099, 10:00–12:00 · S/\u00a080.00');
    expect(within(dialog).queryByRole('group', { name: 'Mes de los pagos' })).not.toBeInTheDocument();
  });

  it('shows "Cuánto falta": the pill, the tiles with Falta highlighted, and the bar', async () => {
    const { dialog } = await single([payment('p1', 30)]);
    expect(within(dialog).getByRole('heading', { level: 3, name: 'Cuánto falta' })).toBeInTheDocument();
    expect(within(dialog).getByText('Pendiente')).toBeInTheDocument();
    expect(tile(dialog, 'Alquiler')).toHaveTextContent('S/ 80.00');
    expect(tile(dialog, 'Pagado')).toHaveTextContent('S/ 30.00');
    expect(tile(dialog, 'Falta')).toHaveTextContent('S/ 50.00');
    expect(tile(dialog, 'Falta')).toHaveClass('rent-payments__tile--missing');
    const bar = within(dialog).getByRole('img', { name: 'Pagado S/\u00a030.00 de S/\u00a080.00' });
    expect(bar.firstChild).toHaveStyle({ width: '37.5%' });
  });

  it.each([
    [[], 'Todavía no pagaste'],
    [[payment('p1', 40)], 'Pagaste la mitad'],
    [[payment('p1', 30)], 'Pagaste el 37 %'],
    [[payment('p1', 80)], 'Pagaste todo'],
    [[payment('p1', 130)], 'Pagaste todo'],
  ])('says in the caption how much was paid, capitalized when it stands alone (%j)', async (payments, caption) => {
    const { dialog } = await single(payments);
    expect(within(dialog).getByText(caption)).toBeInTheDocument();
  });

  it('says "Pagado" and no Falta when paid, and the extra when overpaid, with the bar capped', async () => {
    const { dialog } = await single([payment('p1', 130)]);
    expect(within(dialog).getByText('Pagado de más: S/ 50.00')).toBeInTheDocument();
    expect(tile(dialog, 'Falta')).not.toHaveClass('rent-payments__tile--missing');
    expect(within(dialog).getByRole('img', { name: 'Pagado S/\u00a0130.00 de S/\u00a080.00' }).firstChild)
      .toHaveStyle({ width: '100%' });
  });

  it('draws the payments as a list on a phone, with the total after the rows', async () => {
    const { user, services, dialog } = await single([payment('p1', 30, { note: 'Adelanto', method: 'transfer' }), payment('p2', 20)]);
    expect(within(dialog).getByRole('heading', { level: 3, name: 'Pagos registrados' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('table')).not.toBeInTheDocument();
    expect(within(dialog).getByText('S/ 30.00', { selector: 'li strong' })).toBeInTheDocument();
    expect(within(dialog).getByText('1 ene 2099 · Transferencia · Adelanto')).toBeInTheDocument();
    expect(within(dialog).getByText('1 ene 2099 · Efectivo · Sin nota')).toBeInTheDocument();
    expect(within(dialog).getByText('Total pagado').parentElement).toHaveTextContent('S/ 50.00');

    await user.click(within(dialog).getAllByRole('button', { name: 'Eliminar pago del 1 ene 2099' })[0]);
    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar este pago?');
    expect(services.rentalsAdmin.removeRentPayment).toHaveBeenCalledWith('p1');
  });

  it('draws the payments as a table on a desktop, with the note under the date and a total row', async () => {
    wide();
    const { dialog } = await single([payment('p1', 30, { note: 'Adelanto' }), payment('p2', 20)]);
    const table = within(dialog).getByRole('table', { name: 'Pagos registrados' });
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent))
      .toEqual(['Fecha', 'Monto', 'Medio', 'Acciones']);
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('1 ene 2099Adelanto');
    expect(within(table).getAllByRole('row')[2]).toHaveTextContent('1 ene 2099Sin nota');
    expect(within(table).getAllByRole('button', { name: 'Eliminar pago del 1 ene 2099' })).toHaveLength(2);
    expect(within(table).getByText('Total pagado').closest('tr')).toHaveTextContent('S/ 50.00');
  });

  it('keeps "Todavía no hay pagos." and no total when there are none', async () => {
    const { dialog } = await single([]);
    expect(within(dialog).getByText('Todavía no hay pagos.')).toBeInTheDocument();
    expect(within(dialog).queryByText('Total pagado')).not.toBeInTheDocument();
  });

  it('explains the amount only while it is what is missing', async () => {
    const { dialog } = await single([payment('p1', 30)]);
    expect(within(dialog).getByRole('heading', { level: 3, name: 'Registrar un pago' })).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('50.00');
    expect(within(dialog).getByText('Es lo que falta. Puedes pagar menos.')).toBeInTheDocument();
    set(dialog, 'Monto', '10');
    expect(within(dialog).queryByText('Es lo que falta. Puedes pagar menos.')).not.toBeInTheDocument();
  });

  it('says what will be paid once the amount is recorded, while the amount is a number above zero', async () => {
    const { dialog } = await single([payment('p1', 30)]);
    expect(within(dialog).getByText('Quedará pagado: S/ 80.00')).toBeInTheDocument();
    set(dialog, 'Monto', '10');
    expect(within(dialog).getByText('Quedará pagado: S/ 40.00')).toBeInTheDocument();
    set(dialog, 'Monto', '0');
    expect(within(dialog).queryByText(/Quedará pagado/)).not.toBeInTheDocument();
    set(dialog, 'Monto', 'abc');
    expect(within(dialog).queryByText(/Quedará pagado/)).not.toBeInTheDocument();
  });

  it('records the payment from the bar, and "Cerrar" in the bar closes the panel', async () => {
    const { user, services, dialog } = await single([payment('p1', 30)]);
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));
    expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith(
      expect.objectContaining({ rentalId: 'rent-future', amount: 50 }),
    );

    const [, bar] = within(dialog).getAllByRole('button', { name: 'Cerrar' });
    await user.click(bar);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Pagos Ana Ruiz' })).not.toBeInTheDocument());
  });

  describe('of a month of a rental that repeats', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    });
    afterEach(() => { vi.useRealTimers(); });

    const open = async (extra = {}, month = 'Febrero') => {
      const user = userEvent.setup();
      const services = setup({
        recurring: [repeating('rr1', { weekdays: [4, 5], startsAt: '15:00', endsAt: '17:00' })],
        payments: [
          payment('pj', 100, { rentalId: null, recurringRentalId: 'rr1', month: '2099-01-01' }),
          payment('pf', 320, { rentalId: null, recurringRentalId: 'rr1', month: '2099-02-01' }),
        ],
        ...extra,
      });
      await paymentsOf(user, 'Beto Luna (se repite)', `Pagos Beto Luna (se repite) ${month} de 2099`);
      return { user, services, dialog: screen.getByRole('dialog', { name: 'Pagos Beto Luna' }) };
    };

    it('is titled with the renter only and says the days, the hours and the rent per date', async () => {
      const { dialog } = await open();
      expect(dialog).toHaveTextContent('Jueves y viernes, 15:00–17:00 · S/ 80.00 por fecha');
    });

    const offered = (dialog) => within(within(dialog).getByRole('group', { name: 'Mes de los pagos' }))
      .getAllByRole('radio').map((r) => r.closest('label').textContent);

    it('offers this month and the next, not every month of the detail, with the month of the button chosen', async () => {
      const { dialog } = await open();
      expect(offered(dialog)).toEqual(['Febrero 2099', 'Marzo 2099']);
      expect(within(dialog).getByRole('radio', { name: 'Febrero 2099' })).toBeChecked();
      expect(tile(dialog, 'Alquiler')).toHaveTextContent('S/ 640.00');
      expect(tile(dialog, 'Pagado')).toHaveTextContent('S/ 320.00');
      expect(within(dialog).getByText('8 fechas de febrero · pagaste la mitad')).toBeInTheDocument();
    });

    it('also offers an earlier month opened from the detail, and keeps it while another is chosen', async () => {
      const { user, dialog } = await open({}, 'Enero');
      expect(offered(dialog)).toEqual(['Enero 2099', 'Febrero 2099', 'Marzo 2099']);
      expect(within(dialog).getByRole('radio', { name: 'Enero 2099' })).toBeChecked();
      expect(tile(dialog, 'Alquiler')).toHaveTextContent('S/ 800.00');
      expect(tile(dialog, 'Pagado')).toHaveTextContent('S/ 100.00');
      expect(within(dialog).getByText('10 fechas de enero · pagaste el 12 %')).toBeInTheDocument();

      await user.click(within(dialog).getByRole('radio', { name: 'Febrero 2099' }));
      expect(offered(dialog)).toEqual(['Enero 2099', 'Febrero 2099', 'Marzo 2099']);
      expect(within(dialog).getByRole('radio', { name: 'Febrero 2099' })).toBeChecked();
    });

    it('shows another month, with its payments, and records the next payment against it', async () => {
      const { user, services, dialog } = await open({}, 'Enero');
      await user.click(within(dialog).getByRole('radio', { name: 'Febrero 2099' }));

      expect(screen.getByRole('dialog', { name: 'Pagos Beto Luna' })).toBe(dialog);
      expect(tile(dialog, 'Alquiler')).toHaveTextContent('S/ 640.00');
      expect(tile(dialog, 'Pagado')).toHaveTextContent('S/ 320.00');
      expect(within(dialog).getByText('8 fechas de febrero · pagaste la mitad')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Monto')).toHaveValue('320.00');

      await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));
      expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith(
        expect.objectContaining({ recurringRentalId: 'rr1', month: '2099-02-01', amount: 320 }),
      );
    });

    it('says "Sin precio" with no Falta, no bar and only the count of dates when no rate covers it', async () => {
      const { dialog } = await open({ rates: [] });
      expect(tile(dialog, 'Alquiler')).toHaveTextContent('Sin precio');
      expect(within(dialog).queryByText('Falta', { selector: 'dt' })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('img')).not.toBeInTheDocument();
    });
  });
});
