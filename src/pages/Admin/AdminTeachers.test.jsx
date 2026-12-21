import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation, useParams,
} from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminTeachers from './AdminTeachers';

function PageStub() {
  const { state } = useLocation();
  return <p>{`page ${useParams().id} ${JSON.stringify(state?.back ?? null)}`}</p>;
}

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const teacherRow = (id, name, position, overrides = {}) => ({
  id,
  name,
  short_name: name.split(' ')[0],
  image_key: null,
  bio: 'Bio',
  facebook_url: null,
  instagram_url: null,
  tiktok_url: null,
  birth_date: '1990',
  achievements: [],
  video_ids: [],
  position,
  ...overrides,
});

const CATALOG = {
  genres: [
    { id: 'salsa', name: 'Salsa', position: 0 },
    { id: 'bachata', name: 'Bachata', position: 1 },
  ],
  teachers: [teacherRow('bea-diaz', 'Bea Díaz', 2), teacherRow('ana-perez', 'Ana Pérez', 1)],
  teacherGenres: [{ teacher_id: 'ana-perez', genre_id: 'bachata', position: 0 }],
  courses: [{ id: 'c1', teacher_id: 'ana-perez' }],
  holidays: [],
  courseCycles: [],
  cycleSlots: [],
  rooms: [],
};

function setup({ overrides = {}, catalogFirst = null, entry = '/' } = {}) {
  const teachersAdmin = {
    create: vi.fn(async () => ok()),
    updateProfile: vi.fn(async () => ok()),
    replaceGenres: vi.fn(async () => ok()),
    remove: vi.fn(async () => ok()),
    listAccountLinks: vi.fn(async () => ok([])),
    link: vi.fn(async () => ok()),
    unlink: vi.fn(async () => ok()),
    ...overrides,
  };
  const services = {
    teachersAdmin,
    catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
  };
  if (catalogFirst) {
    services.catalog.loadCatalog.mockResolvedValueOnce(catalogFirst);
  }
  render(
    <MemoryRouter initialEntries={[entry]}>
      <BackendContext.Provider value={{ enabled: true, services }}>
        <Routes>
          <Route path="/" element={<AdminTeachers />} />
          <Route path="/admin/teachers/:id" element={<PageStub />} />
        </Routes>
      </BackendContext.Provider>
    </MemoryRouter>,
  );
  return { teachersAdmin, services };
}

const fill = async (user, label, text) => {
  const field = screen.getByLabelText(label);
  await user.clear(field);
  if (text) await user.type(field, text);
};

describe('AdminTeachers: where a detail page goes back to', () => {
  const BACK = JSON.stringify({ to: '/?q=bea', label: 'Volver a profesores' });

  it('passes its own address (search kept) to the teacher opened from the name', async () => {
    const user = userEvent.setup();
    setup({ entry: '/?q=bea' });
    await user.click(await screen.findByRole('link', { name: 'Ana Pérez' }));

    expect(await screen.findByText(`page ana-perez ${BACK}`)).toBeInTheDocument();
  });

  it('passes it from the Editar button too', async () => {
    const user = userEvent.setup();
    setup({ entry: '/?q=bea' });
    await user.click(await screen.findByRole('button', { name: 'Editar Bea Díaz' }));

    expect(await screen.findByText(`page bea-diaz ${BACK}`)).toBeInTheDocument();
  });
});

describe('AdminTeachers', () => {
  it('is a section with a level 2 heading and lists the teachers in position order', async () => {
    setup();

    const section = screen.getByRole('region', { name: 'Profesores' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Profesores' })).toBeInTheDocument();
    await screen.findByText('Ana Pérez');
    const rows = screen.getAllByRole('row').slice(1).map((row) => row.textContent);
    expect(rows[0]).toMatch(/^Ana PérezAnaBachataNo/);
    expect(rows[1]).toMatch(/^Bea DíazBeaNo/);
  });

  it('links the name to the teacher page and Editar goes there', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('Ana Pérez');

    expect(screen.getByRole('link', { name: 'Ana Pérez' })).toHaveAttribute('href', '/admin/teachers/ana-perez');
    await user.click(screen.getByRole('button', { name: 'Editar Bea Díaz' }));

    expect(await screen.findByText(/^page bea-diaz/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says so, with a retry, when the catalog cannot load', async () => {
    const user = userEvent.setup();
    const { services } = setup({ catalogFirst: fail('NETWORK') });

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los profesores');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    expect(services.catalog.loadCatalog).toHaveBeenCalledTimes(2);
  });

  it('rejects a name whose id already exists, without asking the backend', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Nuevo profesor' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo profesor' });
    expect(within(dialog).queryByLabelText('Biografía')).not.toBeInTheDocument();
    await fill(user, 'Nombre', 'ana perez');
    await fill(user, 'Nombre corto', 'Ana');
    await user.click(within(dialog).getByRole('button', { name: 'Crear y abrir' }));

    expect(await screen.findByText('Ya existe un profesor con ese nombre.')).toBeInTheDocument();
    expect(teachersAdmin.create).not.toHaveBeenCalled();
  });

  it('requires a short name', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Nuevo profesor' }));
    await fill(user, 'Nombre', 'Carla Soto');
    await user.click(screen.getByRole('button', { name: 'Crear y abrir' }));

    expect(await screen.findByText(/nombre corto de hasta 60/)).toBeInTheDocument();
    expect(teachersAdmin.create).not.toHaveBeenCalled();
  });

  it('creates the teacher with the slug id and the next position, then opens its page', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Nuevo profesor' }));
    await fill(user, 'Nombre', 'Carla Soto');
    await fill(user, 'Nombre corto', 'Carla');
    await user.click(screen.getByRole('button', { name: 'Crear y abrir' }));

    expect(await screen.findByText(/^page carla-soto/)).toBeInTheDocument();
    expect(teachersAdmin.create).toHaveBeenCalledWith(expect.objectContaining({
      id: 'carla-soto', name: 'Carla Soto', shortName: 'Carla', position: 3,
    }));
  });

  it('shows the failure of the create and stays on the list', async () => {
    const user = userEvent.setup();
    setup({ overrides: { create: vi.fn(async () => fail('NETWORK')) } });
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Nuevo profesor' }));
    await fill(user, 'Nombre', 'Carla Soto');
    await fill(user, 'Nombre corto', 'Carla');
    await user.click(screen.getByRole('button', { name: 'Crear y abrir' }));

    expect(await screen.findByText(/No hay conexión/)).toBeInTheDocument();
    expect(screen.queryByText(/^page carla-soto/)).not.toBeInTheDocument();
  });

  it('does not delete a teacher a course uses, and explains it', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Eliminar Ana Pérez' }));

    expect(await screen.findByText(/este profesor tiene cursos, clases o pagos registrados/)).toBeInTheDocument();
    expect(teachersAdmin.remove).not.toHaveBeenCalled();
  });

  it('deletes a teacher no course uses once confirmed', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { teachersAdmin } = setup();
    await screen.findByText('Bea Díaz');

    await user.click(screen.getByRole('button', { name: 'Eliminar Bea Díaz' }));

    expect(teachersAdmin.remove).toHaveBeenCalledWith('bea-diaz');
    window.confirm.mockRestore();
  });
});

describe('AdminTeachers layout (odd/tasks/admin-polish S1, S9)', () => {
  it('groups the row actions and keeps the quick create actions in the panel sticky bar', async () => {
    const user = userEvent.setup();
    setup();
    const row = (await screen.findByText('Ana Pérez')).closest('tr');
    const group = within(row).getByRole('group');
    expect(within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label')))
      .toEqual(['Editar Ana Pérez', 'Eliminar Ana Pérez']);
    await user.click(screen.getByRole('button', { name: 'Nuevo profesor' }));
    const bar = screen.getByRole('button', { name: 'Crear y abrir' }).parentElement;
    expect(bar).toHaveClass('slide-over__actions');
    expect(within(bar).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });
});
