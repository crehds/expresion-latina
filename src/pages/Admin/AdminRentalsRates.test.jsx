import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  renderRentals, repeating, set,
} from './AdminRentals.testUtils';

// Tarifas: the hourly rates of the room.
// The page keeps its name while it loads, so wait for its action.
const loaded = async () => {
  await screen.findAllByRole('button', { name: 'Agregar tarifa' });
  return screen.getByRole('region', { name: 'Tarifas' });
};
const RATE_BASE = {
  id: 'rt1', roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40,
};
const RENTAL_BASE = {
  id: 'x', roomId: 'sala-1', renterId: 'r1', renterName: 'Ana Ruiz', date: '2099-02-03', startsAt: '10:00', endsAt: '12:00', rent: 80, note: null, publicTitle: null, cancelledAt: null, cancelReason: null,
};
const setup = (overrides) => renderRentals('/admin/rentals/rates', overrides);

describe('Tarifas (/admin/rentals/rates)', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  describe('hourly rate (S1)', () => {
    it('lists the ranges and adds one', async () => {
      const user = userEvent.setup();
      const services = setup({ rates: [] });
      const card = await loaded();

      // With no rate the empty block offers the action too: the first one is the page's.
      await user.click(within(card).getAllByRole('button', { name: 'Agregar tarifa' })[0]);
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
      const card = await loaded();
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
      const card = await loaded();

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
      const card = await loaded();

      await user.click(within(card).getByRole('button', { name: 'Agregar tarifa' }));
      const dialog = screen.getByRole('dialog', { name: 'Nueva tarifa' });
      set(dialog, 'Desde', '10:00');
      set(dialog, 'Hasta', '12:00');
      set(dialog, 'Precio por hora', '50');
      await user.click(within(dialog).getByRole('button', { name: 'Guardar tarifa' }));

      expect(await within(dialog).findByText('Ese rango se cruza con otra tarifa.')).toBeInTheDocument();
    });
  });

  describe('the page', () => {
    it('has its title, a line of context and the primary action', async () => {
      setup();
      const page = await loaded();
      expect(within(page).getByRole('heading', { level: 2, name: 'Tarifas' })).toBeInTheDocument();
      expect(within(page).getByText('Con ellas se calcula el alquiler cuando no hay un monto acordado.')).toBeInTheDocument();
      expect(within(page).getByRole('button', { name: 'Agregar tarifa' })).toHaveClass('button--primary');
    });

    it('draws the hours the rates cover between 08:00 and 22:30', async () => {
      setup({
        rates: [{ ...RATE_BASE, id: 'a', endsAt: '12:00' }, {
          ...RATE_BASE, id: 'b', startsAt: '12:00', hourlyPrice: 60,
        }],
      });
      const bar = await screen.findByRole('region', { name: 'Horas cubiertas' });
      const items = within(bar).getAllByRole('listitem');
      expect(items.map((item) => item.textContent)).toEqual([
        '08:00 a 12:00 · S/\u00a040.00 por hora',
        '12:00 a 22:30 · S/\u00a060.00 por hora',
      ]);
      expect(items[0].style.left).toBe('0%');
      expect(within(bar).getByText('Todo el horario de la academia tiene precio.')).toBeInTheDocument();
    });

    it('says when some hours have no rate', async () => {
      setup({ rates: [{ ...RATE_BASE, endsAt: '12:00' }] });
      const bar = await screen.findByRole('region', { name: 'Horas cubiertas' });
      expect(within(bar).getByText(/Hay horas sin tarifa/)).toBeInTheDocument();
    });

    it('works out the coming rentals with the domain: hours x rate = rent', async () => {
      setup({
        recurring: [repeating('rc1'), repeating('rc2', { renterName: 'Taller Sur', monthlyRent: 200 })],
      });
      const table = await screen.findByRole('table', { name: 'Así se calcula hoy' });
      const single = within(table).getByRole('row', { name: /Ana Ruiz/ });
      expect(single).toHaveTextContent('2 h × S/ 40.00');
      expect(single).toHaveTextContent('S/ 80.00');
      // The header, the coming rental and the two that repeat: the past one is not worked out.
      expect(within(table).getAllByRole('row')).toHaveLength(4);
      const everyDate = within(table).getByRole('row', { name: /Beto Luna/ });
      expect(everyDate).toHaveTextContent('2 h × S/ 40.00');
      expect(everyDate).toHaveTextContent('S/ 80.00 por fecha');
      const agreed = within(table).getByRole('row', { name: /Taller Sur/ });
      expect(agreed).toHaveTextContent('No usa la tarifa');
      expect(agreed).toHaveTextContent('S/ 200.00 al mes');
    });

    it('shows the rental\'s own rent, and says in words when it is not hours x rate', async () => {
      setup({
        rentals: [RENTAL_BASE, {
          ...RENTAL_BASE, id: 'm1', renterName: 'Marco Villena', startsAt: '19:00', endsAt: '22:00', rent: 100,
        }],
      });
      const table = await screen.findByRole('table', { name: 'Así se calcula hoy' });
      const row = within(table).getByRole('row', { name: /Marco Villena/ });
      expect(row).toHaveTextContent('S/ 100.00');
      expect(row).toHaveTextContent('No usa la tarifa');
      expect(row).not.toHaveTextContent('S/ 120.00');
      expect(within(table).getByRole('row', { name: /Ana Ruiz/ })).not.toHaveTextContent('No usa la tarifa');
    });

    it('writes the dates as the rest of the rentals pages do', async () => {
      setup({ rentals: [RENTAL_BASE] });
      const table = await screen.findByRole('table', { name: 'Así se calcula hoy' });
      const row = within(table).getByRole('row', { name: /Ana Ruiz/ });
      expect(row).toHaveTextContent('3 de febrero de 2099, 10:00–12:00');
      expect(row).not.toHaveTextContent('2099-02-03');
    });

    it('prices a block over two rates without a single multiplier, and says when a part has none', async () => {
      setup({
        rates: [{ ...RATE_BASE, id: 'a', endsAt: '12:00' }, {
          ...RATE_BASE, id: 'b', startsAt: '12:00', endsAt: '14:00', hourlyPrice: 60,
        }],
        rentals: [
          {
            ...RENTAL_BASE, id: 'x1', startsAt: '11:00', endsAt: '13:00', rent: 100,
          },
          {
            ...RENTAL_BASE, id: 'x2', renterName: 'Beto Luna', startsAt: '13:00', endsAt: '15:00', rent: null,
          },
        ],
      });
      const table = await screen.findByRole('table', { name: 'Así se calcula hoy' });
      const two = within(table).getByRole('row', { name: /Ana Ruiz/ });
      expect(two).toHaveTextContent('2 h');
      expect(two).not.toHaveTextContent('×');
      expect(two).toHaveTextContent('S/ 100.00');
      expect(within(table).getByRole('row', { name: /Beto Luna/ })).toHaveTextContent('Sin precio');
    });

    it('stacks both tables as cards on a phone', async () => {
      setup();
      const page = await loaded();
      page.querySelectorAll('table').forEach((table) => {
        expect(table.closest('.data-table')).toHaveClass('data-table--stacked');
      });
    });
  });

  describe('states (S8)', () => {
    it('says it is loading with a status line', async () => {
      setup({ admin: { listRates: vi.fn(() => new Promise(() => {})) } });
      expect(await screen.findByRole('status')).toHaveTextContent('Cargando…');
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('says the read failed and retries', async () => {
      const user = userEvent.setup();
      const listRates = vi.fn()
        .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
        .mockResolvedValue({ ok: true, data: [RATE_BASE] });
      setup({ admin: { listRates } });
      expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los alquileres.');
      await user.click(screen.getByRole('button', { name: 'Reintentar' }));
      expect(await screen.findByRole('table', { name: 'Tarifas por hora' })).toBeInTheDocument();
    });

    it('says there is no rate and offers the action as a secondary button', async () => {
      const user = userEvent.setup();
      setup({ rates: [] });
      expect(await screen.findByText('Todavía no hay una tarifa: no se puede calcular el alquiler hasta que registres una.')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      const [, secondary] = screen.getAllByRole('button', { name: 'Agregar tarifa' });
      expect(secondary).toHaveClass('button--secondary');
      await user.click(secondary);
      expect(screen.getByRole('dialog', { name: 'Nueva tarifa' })).toBeInTheDocument();
    });
  });
});
