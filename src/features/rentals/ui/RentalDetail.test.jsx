import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  RATE, payment, renderRentals, rental, repeating, set,
} from '../../../pages/Admin/AdminRentals.testUtils';

// The detail panel of a rental, opened from a stand-in page through the workspace.
const open = async (user, path, overrides) => {
  const services = renderRentals(path, overrides);
  await user.click(await screen.findByRole('button', { name: 'Abrir detalle' }));
  return services;
};
const dialogOf = (name) => screen.getByRole('dialog', { name });

describe('the rental detail panel', () => {
  beforeEach(() => {
    // Wednesday 4 February 2099 in Lima.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    window.confirm.mockRestore();
  });

  describe('a rental that repeats', () => {
    const path = '/admin/rentals/detail/recurring/rr1';
    const recurring = (extra) => [repeating('rr1', {
      weekdays: [4, 5], startsAt: '15:00', endsAt: '17:00', ...extra,
    })];
    const cancellations = [{
      id: 'rc1', recurringRentalId: 'rr1', date: '2099-02-12', reason: 'Feriado',
    }];

    it('says in plain words who, when, since when, the cost, the public text and the note', async () => {
      const user = userEvent.setup();
      await open(user, path, { recurring: recurring({ publicTitle: 'Ensayo de la compañía', note: 'Trae la llave' }) });

      const dialog = dialogOf('Beto Luna');
      expect(within(dialog).getByText('Se repite cada semana')).toBeInTheDocument();
      expect(within(dialog).getByText('Jueves y viernes, de 15:00 a 17:00')).toBeInTheDocument();
      expect(within(dialog).getByText('1 de enero de 2099, sin fecha de fin')).toBeInTheDocument();
      expect(within(dialog).getByText('S/ 40.00 por hora, S/ 80.00 por fecha')).toBeInTheDocument();
      expect(within(dialog).getByText('Ensayo de la compañía')).toBeInTheDocument();
      expect(within(dialog).getByText('Trae la llave')).toBeInTheDocument();
    });

    it('says the end date, the agreed monthly rent and "Espacio alquilado" when it has no public text', async () => {
      const user = userEvent.setup();
      await open(user, path, { recurring: recurring({ endsOn: '2099-04-30', monthlyRent: 250 }) });

      const dialog = dialogOf('Beto Luna');
      expect(within(dialog).getByText('1 de enero de 2099 hasta 30 de abril de 2099')).toBeInTheDocument();
      expect(within(dialog).getByText('Renta mensual acordada: S/ 250.00')).toBeInTheDocument();
      expect(within(dialog).getByText('Espacio alquilado')).toBeInTheDocument();
    });

    it('lists the months with their dates, rent, payment and state', async () => {
      const user = userEvent.setup();
      await open(user, path, {
        recurring: recurring({ weekdays: [4], startsAt: '18:00', endsAt: '20:00' }),
        recurringCancellations: cancellations,
        payments: [payment('pj', 100, { rentalId: null, recurringRentalId: 'rr1', month: '2099-01-01' })],
      });

      const months = within(dialogOf('Beto Luna')).getByRole('region', { name: 'Pagos por mes' });
      // January: 5 Thursdays x 2 h x 40; February: 4 minus the cancelled one.
      expect(within(months).getByText('Enero de 2099').closest('li'))
        .toHaveTextContent('5 fechas · S/ 400.00 · pagado S/ 100.00Debe S/ 300.00');
      expect(within(months).getByText('Febrero de 2099').closest('li'))
        .toHaveTextContent('3 fechas · S/ 240.00 · pagado S/ 0.00Debe S/ 240.00');
    });

    it('says a prorated month of an agreed rent in words, and an overpaid month with its extra', async () => {
      const user = userEvent.setup();
      await open(user, path, {
        // Thursdays from 15 January 2099: January keeps 3 of its 5; February keeps all 4.
        recurring: recurring({ weekdays: [4], startsOn: '2099-01-15', monthlyRent: 300 }),
        payments: [payment('pj', 250, { rentalId: null, recurringRentalId: 'rr1', month: '2099-02-01' })],
      });

      const months = within(dialogOf('Beto Luna')).getByRole('region', { name: 'Pagos por mes' });
      expect(within(months).getByText('Enero de 2099').closest('li'))
        .toHaveTextContent('3 fechas · S/ 180.00 · pagado S/ 0.00 · proporcional: 3 de 5 fechasDebe S/ 180.00');
      expect(within(months).getByText('Febrero de 2099').closest('li'))
        .toHaveTextContent('4 fechas · S/ 300.00 · pagado S/ 250.00Debe S/ 50.00');
    });

    it('says an overpaid month with the extra', async () => {
      const user = userEvent.setup();
      await open(user, path, {
        recurring: recurring({ monthlyRent: 300 }),
        payments: [payment('pj', 350, { rentalId: null, recurringRentalId: 'rr1', month: '2099-02-01' })],
      });

      const months = within(dialogOf('Beto Luna')).getByRole('region', { name: 'Pagos por mes' });
      expect(within(months).getByText('Febrero de 2099').closest('li')).toHaveTextContent('Pagado de más: S/ 50.00');
    });

    it('opens the payments of a month and closes the detail', async () => {
      const user = userEvent.setup();
      await open(user, path, { recurring: recurring({ monthlyRent: 250 }) });

      await user.click(within(dialogOf('Beto Luna')).getByRole('button', { name: 'Pagos Beto Luna (se repite) Marzo de 2099' }));

      expect(dialogOf('Pagos Beto Luna (se repite) Marzo de 2099')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Beto Luna' })).not.toBeInTheDocument());
    });

    it('shows the first four coming dates and all of them on request', async () => {
      const user = userEvent.setup();
      await open(user, path, { recurring: recurring({ weekdays: [0, 1, 2, 3, 4, 5, 6] }) });

      const dialog = dialogOf('Beto Luna');
      const dates = () => within(within(dialog).getByRole('region', { name: 'Próximas fechas' }))
        .getAllByRole('button', { name: /^Cancelar fecha / });
      expect(dates()).toHaveLength(4);
      await user.click(within(dialog).getByRole('button', { name: 'Ver todas las fechas' }));
      expect(dates()).toHaveLength(56);
    });

    it('cancels one date with an optional reason, and the detail closes', async () => {
      const user = userEvent.setup();
      const services = await open(user, path, { recurring: recurring({ weekdays: [4], startsAt: '18:00', endsAt: '20:00' }) });

      await user.click(within(dialogOf('Beto Luna')).getByRole('button', { name: 'Cancelar fecha 5 de febrero de 2099' }));
      const form = dialogOf('Cancelar fecha');
      set(form, 'Motivo', 'Lluvia');
      await user.click(within(form).getByRole('button', { name: 'Confirmar cancelación' }));

      expect(services.rentalsAdmin.cancelRecurringDate).toHaveBeenCalledWith({
        recurringRentalId: 'rr1', date: '2099-02-05', reason: 'Lluvia',
      });
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Beto Luna' })).not.toBeInTheDocument());
    });

    it('shows a cancelled date with its reason and restores it, the detail staying open', async () => {
      const user = userEvent.setup();
      const services = await open(user, path, {
        recurring: recurring({ weekdays: [4], startsAt: '18:00', endsAt: '20:00' }),
        recurringCancellations: cancellations,
      });

      const dialog = dialogOf('Beto Luna');
      await user.click(within(dialog).getByRole('button', { name: 'Ver todas las fechas' }));
      expect(within(dialog).getByText('12 de febrero de 2099').closest('li')).toHaveTextContent('Cancelado · Feriado');
      await user.click(within(dialog).getByRole('button', { name: 'Restaurar fecha 12 de febrero de 2099' }));

      expect(services.rentalsAdmin.restoreRecurringDate).toHaveBeenCalledWith('rc1');
      expect(dialogOf('Beto Luna')).toBeInTheDocument();
    });

    it('says in the detail itself why a restore was refused', async () => {
      const user = userEvent.setup();
      await open(user, path, {
        recurring: recurring({ weekdays: [4], startsAt: '18:00', endsAt: '20:00' }),
        recurringCancellations: cancellations,
        admin: { restoreRecurringDate: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) },
      });

      const dialog = dialogOf('Beto Luna');
      await user.click(within(dialog).getByRole('button', { name: 'Restaurar fecha 12 de febrero de 2099' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Ese horario ya está ocupado por una clase o por otro alquiler.');
    });

    it('reads at the app\'s body size, not the 10px of the root', async () => {
      const user = userEvent.setup();
      await open(user, path, { recurring: recurring() });

      expect(dialogOf('Beto Luna').querySelector('.rental-detail')).toHaveClass('text-md');
    });

    it('edits the rental, opening its form instead of the detail', async () => {
      const user = userEvent.setup();
      await open(user, path, { recurring: recurring() });

      await user.click(within(dialogOf('Beto Luna')).getByRole('button', { name: 'Editar' }));

      expect(dialogOf('Editar Beto Luna (se repite)')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Beto Luna' })).not.toBeInTheDocument());
    });

    it('cancels the rental from a date, opening the cancel form instead of the detail', async () => {
      const user = userEvent.setup();
      const services = await open(user, path, { recurring: recurring() });

      await user.click(within(dialogOf('Beto Luna')).getByRole('button', { name: 'Cancelar alquiler' }));
      const form = dialogOf('Cancelar alquiler');
      await user.click(within(form).getByRole('button', { name: 'Confirmar cancelación' }));

      expect(services.rentalsAdmin.cancelRecurringRental).toHaveBeenCalledWith('rr1', { from: '2099-02-04', reason: null });
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Beto Luna' })).not.toBeInTheDocument());
    });

    it('shows a cancelled rental with its reason, restores it, and deletes it after asking', async () => {
      const user = userEvent.setup();
      window.confirm.mockReturnValueOnce(false);
      const services = await open(user, path, {
        recurring: recurring({ cancelledFrom: '2099-02-20', cancelReason: 'Reglas' }),
      });

      const dialog = dialogOf('Beto Luna');
      expect(dialog).toHaveTextContent('Cancelado desde 20 de febrero de 2099 · Reglas');
      expect(within(dialog).queryByRole('button', { name: 'Cancelar alquiler' })).not.toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Restaurar' }));
      expect(services.rentalsAdmin.restoreRecurringRental).toHaveBeenCalledWith('rr1');

      await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
      expect(window.confirm).toHaveBeenCalledWith('¿Eliminar el alquiler Beto Luna (se repite)?');
      expect(services.rentalsAdmin.removeRecurringRental).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
      expect(services.rentalsAdmin.removeRecurringRental).toHaveBeenCalledWith('rr1');
    });

    it('closes when its rental is gone after a write', async () => {
      const user = userEvent.setup();
      const state = { recurring: recurring() };
      const services = await open(user, path, state);
      services.rentalsAdmin.listRecurringRentals.mockResolvedValue({ ok: true, data: [] });

      await user.click(within(dialogOf('Beto Luna')).getByRole('button', { name: 'Eliminar' }));

      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Beto Luna' })).not.toBeInTheDocument());
    });
  });

  describe('a single rental', () => {
    const path = '/admin/rentals/detail/rental/rent-future';
    const rentals = (extra) => [
      rental('rent-future', '2099-02-10', '10:00', '12:00', 80, undefined, extra),
    ];

    it('reads at the app\'s body size, not the 10px of the root', async () => {
      const user = userEvent.setup();
      await open(user, path, { rentals: rentals() });

      expect(dialogOf('Ana Ruiz').querySelector('.rental-detail')).toHaveClass('text-md');
    });

    it('says the date and hours, the rent and its payment state, the public text and the note', async () => {
      const user = userEvent.setup();
      await open(user, path, {
        rentals: rentals({ publicTitle: 'Clase abierta', note: 'Pago en efectivo' }),
        payments: [payment('p1', 30, { rentalId: 'rent-future' })],
        rates: [RATE],
      });

      const dialog = dialogOf('Ana Ruiz');
      expect(within(dialog).getByText('10 de febrero de 2099, de 10:00 a 12:00')).toBeInTheDocument();
      expect(within(dialog).getByText('S/ 80.00 · Pendiente · falta S/ 50.00')).toBeInTheDocument();
      expect(within(dialog).getByText('Clase abierta')).toBeInTheDocument();
      expect(within(dialog).getByText('Pago en efectivo')).toBeInTheDocument();
      expect(within(dialog).queryByText('Se repite cada semana')).not.toBeInTheDocument();
    });

    it('says an overpaid rental with the extra', async () => {
      const user = userEvent.setup();
      await open(user, path, { rentals: rentals(), payments: [payment('p1', 130)] });

      expect(dialogOf('Ana Ruiz')).toHaveTextContent('S/ 80.00 · Pagado de más: S/ 50.00');
    });

    it('opens its payments and closes the detail', async () => {
      const user = userEvent.setup();
      await open(user, path, { rentals: rentals() });

      await user.click(within(dialogOf('Ana Ruiz')).getByRole('button', { name: 'Pagos Ana Ruiz' }));

      expect(dialogOf('Pagos Ana Ruiz')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ana Ruiz' })).not.toBeInTheDocument());
    });

    it('edits and cancels it through the workspace forms, one panel at a time', async () => {
      const user = userEvent.setup();
      const services = await open(user, path, { rentals: rentals() });

      await user.click(within(dialogOf('Ana Ruiz')).getByRole('button', { name: 'Editar' }));
      expect(dialogOf('Editar Ana Ruiz')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ana Ruiz' })).not.toBeInTheDocument());
      await user.click(within(dialogOf('Editar Ana Ruiz')).getByRole('button', { name: 'Cancelar' }));
      await user.click(screen.getByRole('button', { name: 'Abrir detalle' }));

      await user.click(within(dialogOf('Ana Ruiz')).getByRole('button', { name: 'Cancelar alquiler' }));
      const form = dialogOf('Cancelar alquiler');
      set(form, 'Motivo', 'Ruido');
      await user.click(within(form).getByRole('button', { name: 'Confirmar cancelación' }));
      expect(services.rentalsAdmin.cancelRental).toHaveBeenCalledWith('rent-future', 'Ruido');
    });

    it('says in the detail why a rental with payments cannot be deleted, and that cancelling keeps them', async () => {
      const user = userEvent.setup();
      await open(user, path, {
        rentals: rentals(),
        admin: { removeRental: vi.fn(async () => ({ ok: false, code: 'IN_USE' })) },
      });

      const dialog = dialogOf('Ana Ruiz');
      await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'No se puede eliminar: tiene pagos registrados. Cancélalo para liberar el horario y conservar sus pagos.',
      );
    });

    it('says a cancelled rental is cancelled and why, restores it, and deletes it after asking', async () => {
      const user = userEvent.setup();
      window.confirm.mockReturnValueOnce(false);
      const services = await open(user, path, {
        rentals: rentals({ cancelledAt: '2099-02-01T10:00:00Z', cancelReason: 'Ruido' }),
      });

      const dialog = dialogOf('Ana Ruiz');
      expect(dialog).toHaveTextContent('Cancelado · Ruido');
      await user.click(within(dialog).getByRole('button', { name: 'Restaurar' }));
      expect(services.rentalsAdmin.restoreRental).toHaveBeenCalledWith('rent-future');

      await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
      expect(window.confirm).toHaveBeenCalledWith('¿Eliminar el alquiler del 10 de febrero de 2099?');
      expect(services.rentalsAdmin.removeRental).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
      expect(services.rentalsAdmin.removeRental).toHaveBeenCalledWith('rent-future');
    });
  });
});
