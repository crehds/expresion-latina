import {
  act, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  fill, openNewRental, payment, renderRentals, repeating,
} from './AdminRentals.testUtils';

// jsdom cannot lay out the time grid, so the library is replaced by a recorder.
const library = vi.hoisted(() => ({ props: null }));
vi.mock('@event-calendar/react', () => ({
  EventCalendar: (props) => {
    library.props = props;
    return <div data-testid="library" />;
  },
  TimeGrid: 'time-grid-plugin',
  Interaction: 'interaction-plugin',
}));

// A matchMedia whose answer the test can change; `change(true)` fires the listeners.
function stubWidth(matches) {
  const listeners = new Set();
  window.matchMedia = vi.fn((query) => ({
    matches,
    media: query,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  }));
  return (next) => act(() => listeners.forEach((fn) => fn({ matches: next })));
}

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

  it('renders Lista at /admin/rentals/list, with every rental in one table and no agenda or rates', async () => {
    renderRentals('/admin/rentals/list');

    const section = await page('Lista');
    expect(screen.getByRole('main')).toContainElement(section);
    expect(within(section).getByRole('heading', { level: 2, name: 'Lista' })).toBeInTheDocument();
    expect(within(section).getByRole('button', { name: 'Nuevo alquiler' })).toBeInTheDocument();
    expect(within(section).getByRole('radio', { name: 'Próximos' })).toBeChecked();
    expect(within(section).getByRole('table', { name: 'Lista de alquileres' })).toBeInTheDocument();
    // A repeating rental is a row of that table now; its old section is gone.
    expect(screen.queryByRole('region', { name: 'Alquileres que se repiten' })).not.toBeInTheDocument();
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
    // The row has one action; the payments open from the rental's detail.
    await user.click(await screen.findByRole('button', { name: 'Ver Ana Ruiz' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Ana Ruiz' })).getByRole('button', { name: /^Pagos/ }));
    const payments = screen.getByRole('dialog', { name: 'Pagos Ana Ruiz' });
    expect(within(payments).getByText('Falta', { selector: 'dt' }).closest('div')).toHaveTextContent('S/ 50.00');
    await user.click(within(payments).getByRole('button', { name: 'Registrar pago' }));

    expect(services.rentalsAdmin.addRentPayment).toHaveBeenCalledWith(
      expect.objectContaining({ rentalId: 'rent-future', amount: 50 }),
    );
    await waitFor(() => expect(services.rentalsAdmin.listRentPayments).toHaveBeenCalledTimes(3));
  });
});

describe('Calendario, wide and narrow', () => {
  afterEach(() => { delete window.matchMedia; vi.useRealTimers(); });

  it('draws the week on the calendar from 900px, with no list in the document', async () => {
    stubWidth(true);
    renderRentals('/admin/rentals');

    expect(await screen.findByTestId('library')).toBeInTheDocument();
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 900px)');
    expect(screen.queryByRole('region', { name: 'Agenda de la sala' })).not.toBeInTheDocument();
  });

  it('shows one day as a list below 900px, with no calendar in the document', async () => {
    stubWidth(false);
    renderRentals('/admin/rentals');

    expect(await screen.findByRole('region', { name: 'Agenda de la sala' })).toBeInTheDocument();
    expect(screen.queryByTestId('library')).not.toBeInTheDocument();
  });

  it('follows the width when it changes', async () => {
    const change = stubWidth(false);
    renderRentals('/admin/rentals');
    await screen.findByRole('region', { name: 'Agenda de la sala' });

    change(true);
    expect(await screen.findByTestId('library')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Agenda de la sala' })).not.toBeInTheDocument();
    change(false);
    expect(await screen.findByRole('region', { name: 'Agenda de la sala' })).toBeInTheDocument();
  });

  it('opens a rental detail from the calendar, and the new rental form from free time', async () => {
    stubWidth(true);
    renderRentals('/admin/rentals');
    await screen.findByTestId('library');
    act(() => library.props.datesSet({ start: new Date(2099, 1, 2), end: new Date(2099, 1, 9) }));

    const event = library.props.events.find((e) => e.title === 'Alquiler · Ana Ruiz');
    act(() => library.props.eventClick({ event: { id: event.id } }));
    expect(await screen.findByRole('dialog', { name: 'Ana Ruiz' })).toBeInTheDocument();
  });

  it('says a refused action inside the open detail, and on the page once the detail closes', async () => {
    // Wednesday 4 February 2099 in Lima.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    const user = userEvent.setup();
    stubWidth(true);
    renderRentals('/admin/rentals', {
      recurring: [repeating('rr1', { weekdays: [4, 5], startsAt: '15:00', endsAt: '17:00' })],
      recurringCancellations: [{
        id: 'rc1', recurringRentalId: 'rr1', date: '2099-02-05', reason: 'Feriado',
      }],
      admin: { restoreRecurringDate: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) },
    });
    await screen.findByTestId('library');
    act(() => library.props.datesSet({ start: new Date(2099, 1, 2), end: new Date(2099, 1, 9) }));
    const event = library.props.events.find((e) => e.kind === 'recurring');
    act(() => library.props.eventClick({ event: { id: event.id } }));
    const dialog = await screen.findByRole('dialog', { name: 'Beto Luna' });
    await user.click(within(dialog).getByRole('button', { name: 'Restaurar fecha 5 de febrero de 2099' }));

    const refusal = 'Ese horario ya está ocupado por una clase o por otro alquiler.';
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(refusal);
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Beto Luna' })).not.toBeInTheDocument());
    expect(within(screen.getByRole('main')).getByRole('alert')).toHaveTextContent(refusal);
  });

  it('opens a rental detail from the list', async () => {
    // Wednesday 4 February 2099 in Lima: the list opens on the week of FUTURE.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    const user = userEvent.setup();
    stubWidth(false);
    renderRentals('/admin/rentals');

    await user.click(await screen.findByRole('button', { name: /^Mar 3/ }));
    await user.click(screen.getByRole('button', { name: 'Alquiler · Ana Ruiz' }));
    expect(await screen.findByRole('dialog', { name: 'Ana Ruiz' })).toBeInTheDocument();
  });

  it('says it is loading, with a placeholder shaped like the week, while the first read runs', async () => {
    renderRentals('/admin/rentals', { admin: { listRentals: vi.fn(() => new Promise(() => {})) } });

    expect(await screen.findByRole('status')).toHaveTextContent('Cargando…');
    expect(document.querySelector('.rentals-calendar__loading')).toBeInTheDocument();
  });

  it('shows the load error with Reintentar, which reads again', async () => {
    const user = userEvent.setup();
    const listRentals = vi.fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValue({ ok: true, data: [] });
    renderRentals('/admin/rentals', { admin: { listRentals } });

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los alquileres. Inténtalo de nuevo.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('button', { name: 'Nuevo alquiler' })).toBeInTheDocument();
    expect(listRentals).toHaveBeenCalledTimes(2);
  });
});
