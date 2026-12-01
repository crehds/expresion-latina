import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  fill, openNewRental, payment, renderRentals,
} from './AdminRentals.testUtils';

// The workspace the three rentals pages share: one read of the data, and the panels.
const page = (name) => screen.findByRole('region', { name });
const menuLink = (name) => within(screen.getByRole('navigation', { name: 'Secciones de administración' }))
  .getByRole('link', { name });

describe('AdminRentals, the workspace of the rentals pages', () => {
  it('renders Calendario at /admin/rentals, with the room agenda and no list or rates', async () => {
    renderRentals('/admin/rentals');

    const section = await page('Calendario');
    expect(screen.getByRole('main')).toContainElement(section);
    expect(within(section).getByRole('heading', { level: 2, name: 'Calendario' })).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Nuevo alquiler' })).toBeInTheDocument();
    expect(within(section).getByRole('region', { name: 'Agenda de la sala' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Lista de alquileres' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Alquileres que se repiten' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Tarifa por hora' })).not.toBeInTheDocument();
  });

  it('renders Lista at /admin/rentals/list, with the rentals and the repeating ones and no agenda or rates', async () => {
    renderRentals('/admin/rentals/list');

    const section = await page('Lista');
    expect(screen.getByRole('main')).toContainElement(section);
    expect(within(section).getByRole('heading', { level: 2, name: 'Lista' })).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Nuevo alquiler' })).toBeInTheDocument();
    expect(within(section).getByRole('radio', { name: 'Próximos' })).toBeChecked();
    expect(within(section).getByRole('table', { name: 'Lista de alquileres' })).toBeInTheDocument();
    expect(within(section).getByRole('region', { name: 'Alquileres que se repiten' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Agenda de la sala' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Tarifa por hora' })).not.toBeInTheDocument();
  });

  it('renders Tarifas at /admin/rentals/rates, with the rates and nothing else', async () => {
    renderRentals('/admin/rentals/rates');

    // The page keeps its name while it loads: its action shows once the data is in.
    await screen.findAllByRole('button', { name: 'Agregar tarifa' });
    const section = await page('Tarifas');
    expect(screen.getByRole('main')).toContainElement(section);
    expect(within(section).getByRole('heading', { level: 2, name: 'Tarifas' })).toBeInTheDocument();
    expect(within(section).getByRole('table', { name: 'Tarifas por hora' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo alquiler' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Agenda de la sala' })).not.toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Lista de alquileres' })).not.toBeInTheDocument();
  });

  it('reads the data once while the administrator moves between the rentals pages', async () => {
    const user = userEvent.setup();
    const services = renderRentals('/admin/rentals');
    await page('Calendario');

    await user.click(menuLink('Lista'));
    expect(await page('Lista')).toBeInTheDocument();
    await user.click(menuLink('Tarifas'));
    expect(await page('Tarifas')).toBeInTheDocument();
    await user.click(menuLink('Calendario'));
    expect(await page('Calendario')).toBeInTheDocument();

    [
      services.catalog.loadCatalog,
      services.coursesAdmin.listCancellations,
      ...['listRenters', 'listRates', 'listRentals', 'listRecurringRentals', 'listRecurringCancellations', 'listRentPayments']
        .map((name) => services.rentalsAdmin[name]),
    ].forEach((read) => expect(read).toHaveBeenCalledTimes(1));
  });

  it('opens the shared panels from the pages: the rental form from Calendario, then the payments from Lista', async () => {
    const user = userEvent.setup();
    const services = renderRentals('/admin/rentals', { payments: [payment('p1', 30)] });

    const form = await openNewRental(user);
    await user.selectOptions(within(form).getByLabelText('Arrendatario'), 'r2');
    fill(form, { from: '08:00', to: '10:00' });
    await user.click(within(form).getByRole('button', { name: 'Crear alquiler' }));
    expect(services.rentalsAdmin.createRental).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(services.rentalsAdmin.listRentals).toHaveBeenCalledTimes(2));

    await user.click(menuLink('Lista'));
    await user.click(await screen.findByRole('button', { name: 'Pagos Ana Ruiz' }));
    const payments = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    expect(within(payments).getByText('Falta: S/ 50.00')).toBeInTheDocument();
    await user.click(within(payments).getByRole('button', { name: 'Registrar pago' }));

    expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith(
      expect.objectContaining({ rentalId: 'rent-future', amount: 50 }),
    );
    await waitFor(() => expect(services.rentalsAdmin.listRentPayments).toHaveBeenCalledTimes(3));
  });
});
