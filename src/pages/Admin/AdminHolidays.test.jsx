import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import BackendContext from '../../shared/backend/BackendContext';
import AdminHolidays from './AdminHolidays';

const HOLIDAYS = [
  { day: '2026-12-25', name: 'Navidad' },
  { day: '2026-07-28', name: 'Fiestas Patrias' },
];

function renderPage({ admin = {} } = {}) {
  const services = {
    catalog: { loadCatalog: vi.fn(async () => ({ ok: true, data: { holidays: HOLIDAYS } })) },
    holidaysAdmin: {
      add: vi.fn(async () => ({ ok: true, data: null })),
      rename: vi.fn(async () => ({ ok: true, data: null })),
      remove: vi.fn(async () => ({ ok: true, data: null })),
      ...admin,
    },
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <AdminHolidays />
    </BackendContext.Provider>,
  );
  return services;
}

const setDay = (value) => fireEvent.change(screen.getByLabelText('Fecha'), { target: { value } });

describe('AdminHolidays', () => {
  // Deleting asks first; the tests that delete answer yes unless they say otherwise.
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    window.confirm.mockRestore();
  });

  it('asks before deleting a holiday and keeps it when the admin says no', async () => {
    window.confirm.mockReturnValue(false);
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Eliminar Navidad' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar el feriado Navidad?');
    expect(services.holidaysAdmin.remove).not.toHaveBeenCalled();
  });

  it('is a section with a level 2 heading, listing holidays by date', async () => {
    renderPage();

    const section = await screen.findByRole('region', { name: 'Feriados' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Feriados' })).toBeInTheDocument();
    const rows = within(section).getAllByRole('row').slice(1).map((row) => row.textContent);
    expect(rows[0]).toMatch(/Fiestas Patrias/);
    expect(rows[1]).toMatch(/Navidad/);
  });

  it('adds a holiday with a date and a name', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Nuevo feriado' }));
    setDay('2026-12-08');
    await user.type(screen.getByLabelText('Nombre'), ' Inmaculada ');
    await user.click(screen.getByRole('button', { name: 'Agregar feriado' }));

    expect(services.holidaysAdmin.add).toHaveBeenCalledWith({ day: '2026-12-08', name: 'Inmaculada' });
    expect(services.catalog.loadCatalog).toHaveBeenCalledTimes(2);
  });

  it('rejects an empty date and a name left empty, without writing', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Nuevo feriado' }));
    await user.click(screen.getByRole('button', { name: 'Agregar feriado' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Elige una fecha válida.');
    setDay('2026-12-08');
    await user.click(screen.getByRole('button', { name: 'Agregar feriado' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el nombre del feriado.');
    expect(services.holidaysAdmin.add).not.toHaveBeenCalled();
  });

  it('rejects a day already on the list', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Nuevo feriado' }));
    setDay('2026-12-25');
    await user.type(screen.getByLabelText('Nombre'), 'Otra');
    await user.click(screen.getByRole('button', { name: 'Agregar feriado' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Ese día ya está en la lista.');
    expect(services.holidaysAdmin.add).not.toHaveBeenCalled();
  });

  it('renames a holiday without touching its day', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Renombrar Navidad' }));
    expect(screen.getByLabelText('Fecha')).toBeDisabled();
    await user.clear(screen.getByLabelText('Nombre'));
    await user.type(screen.getByLabelText('Nombre'), 'Navidad 2026');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(services.holidaysAdmin.rename).toHaveBeenCalledWith('2026-12-25', 'Navidad 2026');
  });

  it('opens the edit panel with the row values and closes it on Cerrar', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Renombrar Navidad' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar feriado' });
    expect(within(dialog).getByLabelText('Fecha')).toHaveValue('2026-12-25');
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('Navidad');
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('deletes a holiday', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Eliminar Navidad' }));

    expect(services.holidaysAdmin.remove).toHaveBeenCalledWith('2026-12-25');
  });

  it('shows the generic message when the database refuses', async () => {
    const user = userEvent.setup();
    renderPage({ admin: { remove: vi.fn(async () => ({ ok: false, code: 'UNKNOWN' })) } });
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Eliminar Navidad' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos guardar el cambio.');
  });

  it('says the holiday is gone when the delete matched no row', async () => {
    const user = userEvent.setup();
    renderPage({ admin: { remove: vi.fn(async () => ({ ok: false, code: 'NOT_FOUND' })) } });
    await screen.findByText('Navidad');

    await user.click(screen.getByRole('button', { name: 'Eliminar Navidad' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos ese registro.');
  });
});

describe('AdminHolidays layout (odd/tasks/admin-polish S1, S9)', () => {
  it('groups the row actions and keeps the panel actions in its sticky bar', async () => {
    const user = userEvent.setup();
    renderPage();
    const row = (await screen.findByText(HOLIDAYS[0].name)).closest('tr');
    const group = within(row).getByRole('group');
    expect(within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label')))
      .toEqual([`Renombrar ${HOLIDAYS[0].name}`, `Eliminar ${HOLIDAYS[0].name}`]);
    await user.click(screen.getByRole('button', { name: 'Nuevo feriado' }));
    const bar = within(screen.getByRole('dialog')).getByRole('button', { name: 'Agregar feriado' }).parentElement;
    expect(bar).toHaveClass('slide-over__actions');
    expect(within(bar).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });
});
