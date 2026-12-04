import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import BackendContext from '../../shared/backend/BackendContext';
import AdminRenters from './AdminRenters';

const RENTERS = [
  {
    id: 'r1', name: 'Ana Ruiz', phone: '999 111 222', email: 'ana@example.test', note: 'Ensayos de teatro',
  },
  {
    id: 'r2', name: 'Beto Luna', phone: null, email: null, note: null,
  },
];

function renderPage(admin = {}) {
  const rentalsAdmin = {
    listRenters: vi.fn(async () => ({ ok: true, data: RENTERS })),
    createRenter: vi.fn(async () => ({ ok: true, data: { id: 'r3' } })),
    updateRenter: vi.fn(async () => ({ ok: true, data: null })),
    removeRenter: vi.fn(async () => ({ ok: true, data: null })),
    ...admin,
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services: { rentalsAdmin } }}>
      <AdminRenters />
    </BackendContext.Provider>,
  );
  return rentalsAdmin;
}

describe('AdminRenters', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  it('lists the renters with their contact data, a section with a level 2 heading', async () => {
    renderPage();

    const section = await screen.findByRole('region', { name: 'Arrendatarios' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Arrendatarios' })).toBeInTheDocument();
    const headers = within(section).getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers.slice(0, 4)).toEqual(['Nombre', 'Teléfono', 'Correo', 'Nota']);
    const row = within(section).getByText('Ana Ruiz').closest('tr');
    expect(row).toHaveTextContent('999 111 222');
    expect(row).toHaveTextContent('ana@example.test');
    expect(row).toHaveTextContent('Ensayos de teatro');
    expect(within(row).getByRole('button', { name: 'Editar Ana Ruiz' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Eliminar Ana Ruiz' })).toBeInTheDocument();
  });

  it('creates a renter from a name alone, leaving the optional fields empty', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Nuevo arrendatario' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo arrendatario' });
    await user.type(within(dialog).getByLabelText(/Nombre/), 'Carla Paz');
    await user.click(within(dialog).getByRole('button', { name: 'Crear arrendatario' }));

    expect(admin.createRenter).toHaveBeenCalledWith({
      name: 'Carla Paz', phone: null, email: null, note: null,
    });
    expect(admin.listRenters).toHaveBeenCalledTimes(2);
  });

  it('asks for the name and holds the length limits of the schema, without writing', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Nuevo arrendatario' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo arrendatario' });
    await user.click(within(dialog).getByRole('button', { name: 'Crear arrendatario' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Escribe el nombre del arrendatario.');

    await user.type(within(dialog).getByLabelText(/Nombre/), 'x'.repeat(121));
    await user.click(within(dialog).getByRole('button', { name: 'Crear arrendatario' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('El nombre admite hasta 120 caracteres.');
    expect(admin.createRenter).not.toHaveBeenCalled();
  });

  it('edits a renter with the values of the row', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Editar Ana Ruiz' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar Ana Ruiz' });
    expect(within(dialog).getByLabelText('Teléfono (opcional)')).toHaveValue('999 111 222');
    await user.clear(within(dialog).getByLabelText('Teléfono (opcional)'));
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

    expect(admin.updateRenter).toHaveBeenCalledWith('r1', {
      name: 'Ana Ruiz', phone: null, email: 'ana@example.test', note: 'Ensayos de teatro',
    });
  });

  it('asks before deleting and keeps the renter when the admin says no', async () => {
    window.confirm.mockReturnValue(false);
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Beto Luna');

    await user.click(screen.getByRole('button', { name: 'Eliminar Beto Luna' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar al arrendatario Beto Luna?');
    expect(admin.removeRenter).not.toHaveBeenCalled();
  });

  it('deletes a renter and reads the list again', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Beto Luna');

    await user.click(screen.getByRole('button', { name: 'Eliminar Beto Luna' }));

    expect(admin.removeRenter).toHaveBeenCalledWith('r2');
    await screen.findByText('Ana Ruiz');
    expect(admin.listRenters).toHaveBeenCalledTimes(2);
  });

  it('says a renter with rentals cannot be deleted, with a fixed message', async () => {
    const user = userEvent.setup();
    renderPage({ removeRenter: vi.fn(async () => ({ ok: false, code: 'IN_USE', message: 'raw db text' })) });
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Eliminar Ana Ruiz' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede eliminar: este arrendatario tiene alquileres.');
    expect(screen.queryByText('raw db text')).not.toBeInTheDocument();
  });

  it('offers a retry when the list cannot load', async () => {
    const user = userEvent.setup();
    const listRenters = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
      .mockResolvedValue({ ok: true, data: RENTERS });
    renderPage({ listRenters });

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los arrendatarios.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Ana Ruiz')).toBeInTheDocument();
  });

  it('shows an initials avatar hidden from assistive technology and what is missing in words', async () => {
    renderPage();

    const row = (await screen.findByText('Beto Luna')).closest('tr');
    expect(within(row).getByText('BL')).toHaveAttribute('aria-hidden', 'true');
    expect(within(row).getByText('Sin teléfono')).toBeInTheDocument();
    expect(within(row).getByText('Sin correo')).toBeInTheDocument();
  });

  it('describes the page with the count of renters and stacks the list as cards on a phone', async () => {
    renderPage();

    const section = await screen.findByRole('region', { name: 'Arrendatarios' });
    expect(within(section).getByText('2 arrendatarios')).toBeInTheDocument();
    expect(within(section).getByRole('table').closest('.data-table')).toHaveClass('data-table--stacked');
    expect(within(section).getByRole('cell', { name: '999 111 222' })).toHaveAttribute('data-label', 'Teléfono');
  });

  it('groups the form as who they are, how to contact them and what to remember', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Nuevo arrendatario' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo arrendatario' });
    expect(within(within(dialog).getByRole('group', { name: 'Quién es' })).getByLabelText(/Nombre/)).toBeInTheDocument();
    const contact = within(dialog).getByRole('group', { name: 'Cómo contactarlo' });
    expect(within(contact).getByLabelText('Teléfono (opcional)')).toBeInTheDocument();
    expect(within(contact).getByLabelText('Correo (opcional)')).toBeInTheDocument();
    expect(within(within(dialog).getByRole('group', { name: 'Para recordar' })).getByLabelText('Nota (opcional)')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();
  });

  it('deletes from the footer of the panel when editing, after asking, and closes it', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Beto Luna');

    await user.click(screen.getByRole('button', { name: 'Editar Beto Luna' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar Beto Luna' });
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar al arrendatario Beto Luna?');
    expect(admin.removeRenter).toHaveBeenCalledWith('r2');
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar Beto Luna' })).not.toBeInTheDocument());
  });

  it('shows the refusal on the page when the panel deletes a renter with rentals', async () => {
    const user = userEvent.setup();
    renderPage({ removeRenter: vi.fn(async () => ({ ok: false, code: 'IN_USE' })) });
    await screen.findByText('Ana Ruiz');

    await user.click(screen.getByRole('button', { name: 'Editar Ana Ruiz' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Editar Ana Ruiz' })).getByRole('button', { name: 'Eliminar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede eliminar: este arrendatario tiene alquileres.');
  });

  it('says it is loading with a status line while the read runs', async () => {
    renderPage({ listRenters: vi.fn(() => new Promise(() => {})) });

    expect(await screen.findByRole('status')).toHaveTextContent('Cargando…');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('offers the create action when there are no renters', async () => {
    const user = userEvent.setup();
    renderPage({ listRenters: vi.fn(async () => ({ ok: true, data: [] })) });

    expect(await screen.findByText('Todavía no hay arrendatarios.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: 'Nuevo arrendatario' });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[1]);
    expect(screen.getByRole('dialog', { name: 'Nuevo arrendatario' })).toBeInTheDocument();
  });
});
