import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminTeachers from './AdminTeachers';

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
  courseSlots: [],
  rooms: [],
};

const MEMBERS = {
  p1: { id: 'p1', fullName: 'Luis Gómez', email: 'luis@example.test' },
  p2: { id: 'p2', fullName: 'Mara Ruiz', email: 'mara@example.test' },
};

function setup({ links = [], overrides = {}, catalogFirst = null } = {}) {
  const teachersAdmin = {
    create: vi.fn(async () => ok()),
    updateProfile: vi.fn(async () => ok()),
    replaceGenres: vi.fn(async () => ok()),
    remove: vi.fn(async () => ok()),
    listAccountLinks: vi.fn(async () => ok(links)),
    link: vi.fn(async () => ok()),
    unlink: vi.fn(async () => ok()),
    ...overrides,
  };
  const services = {
    teachersAdmin,
    catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
    membership: {
      searchMembers: vi.fn(async () => ok(Object.values(MEMBERS))),
      getMember: vi.fn(async (id) => (MEMBERS[id] ? ok(MEMBERS[id]) : fail('NOT_FOUND'))),
    },
  };
  if (catalogFirst) {
    services.catalog.loadCatalog.mockResolvedValueOnce(catalogFirst);
  }
  render(
    <MemoryRouter>
      <BackendContext.Provider value={{ enabled: true, services }}>
        <AdminTeachers />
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

  it('opens the edit panel with the row values and closes it on Cerrar', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Editar Ana Pérez' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar Ana Pérez' });
    expect(within(dialog).getByLabelText('Nombre')).toHaveValue('Ana Pérez');
    expect(within(dialog).getByRole('checkbox', { name: 'Bachata' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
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
    await fill(user, 'Nombre', 'ana perez');
    await fill(user, 'Nombre corto', 'Ana');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Ya existe un profesor con ese nombre.')).toBeInTheDocument();
    expect(teachersAdmin.create).not.toHaveBeenCalled();
  });

  it('rejects a social link that is not http or https and a bad birth date', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Nuevo profesor' }));
    await fill(user, 'Nombre', 'Carla Soto');
    await fill(user, 'Nombre corto', 'Carla');
    await fill(user, 'Instagram', `${'java'}script:alert(1)`);
    await fill(user, /^Nacimiento/, '1990-02-30');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText(/empiece con http/)).toBeInTheDocument();
    expect(screen.getByText(/fecha válida/)).toBeInTheDocument();
    expect(teachersAdmin.create).not.toHaveBeenCalled();
  });

  it('creates a teacher with the slug id, the next position and the genres in selection order', async () => {
    const user = userEvent.setup();
    const { teachersAdmin, services } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Nuevo profesor' }));
    await fill(user, 'Nombre', 'Carla Soto');
    await fill(user, 'Nombre corto', 'Carla');
    await user.click(screen.getByRole('button', { name: 'Agregar logro' }));
    await user.type(screen.getByLabelText('Logro'), 'Campeona');
    await user.type(screen.getByLabelText('Año (opcional)'), '2019');
    await user.click(screen.getByRole('checkbox', { name: 'Bachata' }));
    await user.click(screen.getByRole('checkbox', { name: 'Salsa' }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(teachersAdmin.create).toHaveBeenCalledWith(expect.objectContaining({
      id: 'carla-soto',
      name: 'Carla Soto',
      position: 3,
      achievements: [{ title: 'Campeona', year: 2019 }],
    }));
    expect(teachersAdmin.replaceGenres).toHaveBeenCalledWith('carla-soto', ['bachata', 'salsa']);
    expect(services.catalog.loadCatalog).toHaveBeenCalledTimes(2);
  });

  it('edits a teacher: the id is not editable and the genres are replaced', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Editar Ana Pérez' }));
    expect(screen.getByRole('checkbox', { name: 'Bachata' })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: 'Salsa' }));
    await fill(user, 'Nombre corto', 'Anita');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(teachersAdmin.updateProfile).toHaveBeenCalledWith(expect.objectContaining({
      id: 'ana-perez', shortName: 'Anita',
    }));
    expect(teachersAdmin.create).not.toHaveBeenCalled();
    expect(teachersAdmin.replaceGenres).toHaveBeenCalledWith('ana-perez', ['bachata', 'salsa']);
  });

  it('does not delete a teacher a course uses, and explains it', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByText('Ana Pérez');

    await user.click(screen.getByRole('button', { name: 'Eliminar Ana Pérez' }));

    expect(await screen.findByText(/hay cursos que usan a este profesor/)).toBeInTheDocument();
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

  describe('the account link', () => {
    it('shows the linked member, or that there is none', async () => {
      const user = userEvent.setup();
      setup({ links: [{ teacherId: 'ana-perez', profileId: 'p1' }] });
      await screen.findByText('Ana Pérez');

      await user.click(screen.getByRole('button', { name: 'Editar Ana Pérez' }));
      expect(await screen.findByText(/Luis Gómez/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Cancelar' }));
      await user.click(screen.getByRole('button', { name: 'Editar Bea Díaz' }));
      expect(await screen.findByText('Sin cuenta vinculada')).toBeInTheDocument();
    });

    it('searches members and links the chosen one', async () => {
      const user = userEvent.setup();
      const { teachersAdmin, services } = setup();
      await screen.findByText('Ana Pérez');

      await user.click(screen.getByRole('button', { name: 'Editar Bea Díaz' }));
      await user.type(await screen.findByLabelText('Buscar cuenta por nombre o correo'), 'mara');
      await user.click(screen.getByRole('button', { name: 'Buscar' }));
      await user.click(await screen.findByRole('button', { name: 'Vincular Mara Ruiz' }));

      expect(services.membership.searchMembers).toHaveBeenLastCalledWith('mara');
      expect(teachersAdmin.link).toHaveBeenCalledWith({ teacherId: 'bea-diaz', profileId: 'p2' });
    });

    it('refuses an account already linked to another teacher, without asking the backend', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup({ links: [{ teacherId: 'ana-perez', profileId: 'p1' }] });
      await screen.findByText('Ana Pérez');

      await user.click(screen.getByRole('button', { name: 'Editar Bea Díaz' }));
      await user.click(await screen.findByRole('button', { name: 'Buscar' }));
      await user.click(await screen.findByRole('button', { name: 'Vincular Luis Gómez' }));

      expect(await screen.findByText('Esa cuenta ya está vinculada a otro profesor.')).toBeInTheDocument();
      expect(teachersAdmin.link).not.toHaveBeenCalled();
    });

    it('explains a FORBIDDEN link as a missing privacy notice or email confirmation', async () => {
      const user = userEvent.setup();
      setup({ overrides: { link: vi.fn(async () => fail('FORBIDDEN')) } });
      await screen.findByText('Ana Pérez');

      await user.click(screen.getByRole('button', { name: 'Editar Bea Díaz' }));
      await user.click(await screen.findByRole('button', { name: 'Buscar' }));
      await user.click(await screen.findByRole('button', { name: 'Vincular Mara Ruiz' }));

      expect(await screen.findByText(/aceptado el aviso de privacidad y confirmado su correo/)).toBeInTheDocument();
    });

    it('unlinks the account', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup({ links: [{ teacherId: 'ana-perez', profileId: 'p1' }] });
      await screen.findByText('Ana Pérez');

      await user.click(screen.getByRole('button', { name: 'Editar Ana Pérez' }));
      await user.click(await screen.findByRole('button', { name: 'Desvincular' }));

      expect(teachersAdmin.unlink).toHaveBeenCalledWith('ana-perez');
    });
  });
});
