import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderRentals, set } from './AdminRentals.testUtils';

// Tarifas: the hourly rates of the room.
const setup = (overrides) => renderRentals('/admin/rentals/rates', overrides);

describe('Tarifas (/admin/rentals/rates)', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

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
});
