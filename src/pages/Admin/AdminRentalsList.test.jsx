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

  it('is a section with a level 2 heading, listing upcoming rentals first and past ones on request', async () => {
    const user = userEvent.setup();
    setup();

    const section = await screen.findByRole('region', { name: 'Lista' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Lista' })).toBeInTheDocument();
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

  describe('cancelling a one-off rental (S10)', () => {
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
