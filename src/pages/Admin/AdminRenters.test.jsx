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
});
