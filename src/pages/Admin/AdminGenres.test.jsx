import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import BackendContext from '../../shared/backend/BackendContext';
import AdminGenres from './AdminGenres';

const genre = (id, name, kind, position) => ({
  id, name, kind, description: '', accent_color: null, video_ids: [], position,
});

function renderPage({ genres, courses = [], admin = {} }) {
  const services = {
    catalog: {
      loadCatalog: vi.fn(async () => ({ ok: true, data: { genres, courses, holidays: [] } })),
    },
    genresAdmin: {
      create: vi.fn(async () => ({ ok: true, data: null })),
      update: vi.fn(async () => ({ ok: true, data: null })),
      remove: vi.fn(async () => ({ ok: true, data: null })),
      ...admin,
    },
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <AdminGenres />
    </BackendContext.Provider>,
  );
  return services;
}

const GENRES = [genre('bachata', 'Bachata', 'rehearsal', 2), genre('salsa', 'Salsa', 'class', 1)];

describe('AdminGenres', () => {
  // Deleting asks first; the tests that delete answer yes unless they say otherwise.
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    window.confirm.mockRestore();
  });

  it('asks before deleting a genre and keeps it when the admin says no', async () => {
    window.confirm.mockReturnValue(false);
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Eliminar Bachata' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar el género Bachata?');
    expect(services.genresAdmin.remove).not.toHaveBeenCalled();
  });

  it('is a section with a level 2 heading, listing genres by position with their kind', async () => {
    renderPage({ genres: GENRES });

    const section = await screen.findByRole('region', { name: 'Géneros' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Géneros' })).toBeInTheDocument();
    const rows = within(section).getAllByRole('row').slice(1).map((row) => row.textContent);
    expect(rows[0]).toMatch(/^SalsaClase10/);
    expect(rows[1]).toMatch(/^BachataEnsayo20/);
  });

  it('creates a genre whose id comes from its name', async () => {
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES, courses: [{ id: 'c1', genre_id: 'salsa' }] });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Nuevo género' }));
    await user.type(screen.getByLabelText('Nombre'), 'Cumbia Ñ');
    await user.selectOptions(screen.getByLabelText('Tipo'), 'rehearsal');
    await user.click(screen.getByRole('button', { name: 'Crear género' }));

    expect(services.genresAdmin.create).toHaveBeenCalledWith({
      id: 'cumbia-n', name: 'Cumbia Ñ', kind: 'rehearsal', description: '', accentColor: null, position: 3,
    });
    expect(services.catalog.loadCatalog).toHaveBeenCalledTimes(2);
  });

  it('picks the accent colour with the colour picker and shows its code', async () => {
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES, courses: [] });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Nuevo género' }));
    await user.type(screen.getByLabelText('Nombre'), 'Zouk');
    // jsdom has no picker dialog; a change event is what the browser sends on a pick.
    fireEvent.input(screen.getByLabelText('Elegir color'), { target: { value: '#ff8800' } });
    expect(screen.getByLabelText('Color de acento (opcional)')).toHaveValue('#ff8800');
    await user.click(screen.getByRole('button', { name: 'Crear género' }));

    expect(services.genresAdmin.create).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'zouk', accentColor: '#ff8800' }),
    );
  });

  it('shows a typed six-digit code in the colour picker', async () => {
    const user = userEvent.setup();
    renderPage({ genres: GENRES, courses: [] });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Nuevo género' }));
    await user.type(screen.getByLabelText('Color de acento (opcional)'), '#12ab34');

    expect(screen.getByLabelText('Elegir color')).toHaveValue('#12ab34');
  });

  it('rejects a name whose id already exists, without writing', async () => {
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Nuevo género' }));
    await user.type(screen.getByLabelText('Nombre'), 'SALSA');
    await user.click(screen.getByRole('button', { name: 'Crear género' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Ya existe un género con ese nombre.');
    expect(services.genresAdmin.create).not.toHaveBeenCalled();
  });

  it('rejects a name that gives an empty id and an empty name', async () => {
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Nuevo género' }));
    await user.click(screen.getByRole('button', { name: 'Crear género' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe el nombre del género.');
    await user.type(screen.getByLabelText('Nombre'), '!!!');
    await user.click(screen.getByRole('button', { name: 'Crear género' }));
    expect(screen.getByRole('alert')).toHaveTextContent('al menos una letra o un número');
    expect(services.genresAdmin.create).not.toHaveBeenCalled();
  });

  it('edits a genre keeping its id', async () => {
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Editar Salsa' }));
    await user.clear(screen.getByLabelText('Nombre'));
    await user.type(screen.getByLabelText('Nombre'), 'Salsa casino');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(services.genresAdmin.update).toHaveBeenCalledWith({
      id: 'salsa', name: 'Salsa casino', kind: 'class', description: '', accentColor: null, position: 1,
    });
  });

  it('opens the edit panel with the row values and closes it on Cerrar', async () => {
    const user = userEvent.setup();
    renderPage({ genres: GENRES });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Editar Salsa' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar Salsa' });
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('Salsa');
    expect(within(dialog).getByLabelText('Posición')).toHaveValue('1');
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('deletes a genre no course uses', async () => {
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES, courses: [{ id: 'c1', genre_id: 'salsa' }] });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Eliminar Bachata' }));

    expect(services.genresAdmin.remove).toHaveBeenCalledWith('bachata');
  });

  it('does not delete a genre a course uses and says why', async () => {
    const user = userEvent.setup();
    const services = renderPage({ genres: GENRES, courses: [{ id: 'c1', genre_id: 'salsa' }] });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Eliminar Salsa' }));

    expect(screen.getByRole('alert')).toHaveTextContent('hay cursos que usan este género');
    expect(services.genresAdmin.remove).not.toHaveBeenCalled();
  });

  it('shows the generic message when the database refuses, keeping the form', async () => {
    const user = userEvent.setup();
    renderPage({
      genres: GENRES,
      admin: { create: vi.fn(async () => ({ ok: false, code: 'UNKNOWN' })) },
    });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Nuevo género' }));
    await user.type(screen.getByLabelText('Nombre'), 'Cumbia');
    await user.click(screen.getByRole('button', { name: 'Crear género' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos guardar el cambio.');
    expect(screen.getByLabelText('Nombre')).toHaveValue('Cumbia');
  });

  it('says the genre is gone when the write matched no row', async () => {
    const user = userEvent.setup();
    renderPage({
      genres: GENRES,
      admin: { create: vi.fn(async () => ({ ok: false, code: 'NOT_FOUND' })) },
    });
    await screen.findByText('Salsa');

    await user.click(screen.getByRole('button', { name: 'Nuevo género' }));
    await user.type(screen.getByLabelText('Nombre'), 'Cumbia');
    await user.click(screen.getByRole('button', { name: 'Crear género' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos ese registro.');
  });

  it('offers a retry when the list cannot load', async () => {
    const user = userEvent.setup();
    const loadCatalog = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
      .mockResolvedValue({ ok: true, data: { genres: GENRES, courses: [], holidays: [] } });
    render(
      <BackendContext.Provider
        value={{ enabled: true, services: { catalog: { loadCatalog }, genresAdmin: {} } }}
      >
        <AdminGenres />
      </BackendContext.Provider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los géneros.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Salsa')).toBeInTheDocument();
  });
});

describe('AdminGenres layout (odd/tasks/admin-polish S1, S9)', () => {
  it('groups the row actions and keeps the panel actions in its sticky bar', async () => {
    const user = userEvent.setup();
    renderPage({ genres: GENRES });
    const row = (await screen.findByText('Salsa')).closest('tr');
    const group = within(row).getByRole('group');
    expect(within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label')))
      .toEqual(['Editar Salsa', 'Eliminar Salsa']);
    await user.click(screen.getByRole('button', { name: 'Editar Salsa' }));
    const bar = within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar cambios' }).parentElement;
    expect(bar).toHaveClass('slide-over__actions');
    expect(within(bar).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });
});
