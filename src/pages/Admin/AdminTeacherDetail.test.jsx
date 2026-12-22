import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import toJpeg from '../../shared/toJpeg';
import AdminTeacherDetail from './AdminTeacherDetail';

// The browser's canvas, which jsdom has not: the photo comes out as a small JPEG.
vi.mock('../../shared/toJpeg', () => ({ default: vi.fn() }));

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const teacherRow = (id, name, position, overrides = {}) => ({
  id,
  name,
  short_name: name.split(' ')[0],
  image_key: null,
  bio: 'Bio de prueba',
  facebook_url: null,
  instagram_url: 'https://instagram.com/ana',
  tiktok_url: null,
  birth_date: '1990',
  achievements: [{ title: 'Campeona', year: 2019 }],
  video_ids: [],
  position,
  ...overrides,
});

const CATALOG = {
  genres: [
    { id: 'salsa', name: 'Salsa', position: 0 },
    { id: 'bachata', name: 'Bachata', position: 1 },
    { id: 'kizomba', name: 'Kizomba', position: 2 },
  ],
  teachers: [teacherRow('bea-diaz', 'Bea Díaz', 2), teacherRow('ana-perez', 'Ana Pérez', 1)],
  teacherGenres: [
    { teacher_id: 'ana-perez', genre_id: 'bachata', position: 0 },
    { teacher_id: 'ana-perez', genre_id: 'salsa', position: 1 },
  ],
  courses: [{ id: 'c1', teacher_id: 'ana-perez' }, { id: 'c2', teacher_id: 'ana-perez' }],
  holidays: [],
  courseCycles: [],
  cycleSlots: [],
  rooms: [],
};

const MEMBERS = {
  p1: { id: 'p1', fullName: 'Luis Gómez', email: 'luis@example.test' },
  p2: { id: 'p2', fullName: 'Mara Ruiz', email: 'mara@example.test' },
};

function setup({
  id = 'ana-perez', links = [], overrides = {}, state = undefined, bar = null, teacher = {},
} = {}) {
  const teachersAdmin = {
    updateProfile: vi.fn(async () => ok()),
    replaceGenres: vi.fn(async () => ok()),
    remove: vi.fn(async () => ok()),
    listAccountLinks: vi.fn(async () => ok(links)),
    link: vi.fn(async () => ok()),
    unlink: vi.fn(async () => ok()),
    ...overrides,
  };
  const teachers = CATALOG.teachers.map((row) => (row.id === id ? { ...row, ...teacher } : row));
  const services = {
    teachersAdmin,
    catalog: { loadCatalog: vi.fn(async () => ok({ ...CATALOG, teachers })) },
    membership: {
      searchMembers: vi.fn(async () => ok(Object.values(MEMBERS))),
      getMember: vi.fn(async (pid) => (MEMBERS[pid] ? ok(MEMBERS[pid]) : fail('NOT_FOUND'))),
    },
  };
  render(
    <MemoryRouter initialEntries={[{ pathname: `/admin/teachers/${id}`, state }]}>
      <BackendContext.Provider value={{ enabled: true, services }}>
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/teachers/:teacherId" element={<AdminTeacherDetail />} />
            <Route path="/admin/teachers" element={<p>list page</p>} />
          </Routes>
        </AdminBarContext.Provider>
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

const save = (user) => user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

describe('AdminTeacherDetail: where "Volver" goes', () => {
  it('returns to the page the user came from', async () => {
    setup({ state: { back: { to: '/admin/teachers?q=ana', label: 'Volver a profesores' } } });

    expect(await screen.findByRole('link', { name: 'Volver a profesores' }))
      .toHaveAttribute('href', '/admin/teachers?q=ana');
  });

  it('shows the origin label, also for an unknown teacher', async () => {
    setup({
      id: 'nadie',
      state: { back: { to: '/admin/courses/c-1', label: 'Volver al curso' } },
    });

    expect(await screen.findByRole('link', { name: 'Volver al curso' }))
      .toHaveAttribute('href', '/admin/courses/c-1');
  });

  it.each([undefined, { back: { to: 'https://evil.example', label: 'Fuera' } }])(
    'falls back to the list for %j',
    async (state) => {
      setup({ state });

      expect(await screen.findByRole('link', { name: 'Volver a profesores' }))
        .toHaveAttribute('href', '/admin/teachers');
    },
  );
});

describe('AdminTeacherDetail', () => {
  it('shows the card and the sections with the teacher values', async () => {
    setup();

    const card = await screen.findByRole('complementary', { name: 'Ana Pérez' });
    expect(screen.getByRole('heading', { level: 2, name: 'Ana Pérez' })).toBeInTheDocument();
    expect(within(card).getByText('AP')).toBeInTheDocument();
    expect(within(card).getByText(String(new Date().getFullYear() - 1990))).toBeInTheDocument();
    expect(within(card).getByText('2')).toBeInTheDocument();
    expect(within(card).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Bachata', 'Salsa']);
    expect(within(card).getByText('Sin cuenta vinculada')).toBeInTheDocument();
    // Two cards (admin-polish S8); the profile's sections sit inside the first.
    ['Perfil', 'Cuenta'].forEach((name) => {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    });
    ['Datos', 'Logros', 'Redes'].forEach((name) => {
      expect(screen.getByRole('heading', { level: 4, name })).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Nombre')).toHaveValue('Ana Pérez');
    expect(screen.getByLabelText('Biografía')).toHaveValue('Bio de prueba');
    expect(screen.getByLabelText('Instagram')).toHaveValue('https://instagram.com/ana');
    expect(screen.getByLabelText('Logro')).toHaveValue('Campeona');
    expect(screen.getByRole('checkbox', { name: 'Bachata' })).toBeChecked();
    expect(screen.getByRole('link', { name: 'Volver a profesores' })).toHaveAttribute('href', '/admin/teachers');
  });

  it('says so, with the way back, for an unknown teacher', async () => {
    setup({ id: 'nadie' });

    expect(await screen.findByText('No encontramos a este profesor.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a profesores' })).toBeInTheDocument();
  });

  it('saves the profile and the genres in the order they were chosen', async () => {
    const user = userEvent.setup();
    const { teachersAdmin, services } = setup();
    await screen.findByLabelText('Nombre');

    await user.click(screen.getByRole('checkbox', { name: 'Bachata' }));
    await user.click(screen.getByRole('checkbox', { name: 'Kizomba' }));
    await user.click(screen.getByRole('checkbox', { name: 'Bachata' }));
    await fill(user, 'Nombre corto', 'Anita');
    await save(user);

    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
    expect(teachersAdmin.updateProfile).toHaveBeenCalledWith(expect.objectContaining({
      id: 'ana-perez',
      shortName: 'Anita',
      achievements: [{ title: 'Campeona', year: 2019 }],
    }));
    expect(teachersAdmin.replaceGenres).toHaveBeenCalledWith('ana-perez', ['salsa', 'kizomba', 'bachata']);
    expect(services.catalog.loadCatalog).toHaveBeenCalledTimes(2);
  });

  describe('the photo', () => {
    const SMALL = new File(['small'], 'foto.jpg', { type: 'image/jpeg' });
    const PNG = () => new File(['x'], 'foto.png', { type: 'image/png' });
    const UPLOADED = { photo_path: 'uuid.jpg', image_key: null };
    const photoSaved = (teachersAdmin) => {
      const [{ photo, photoPath }] = teachersAdmin.updateProfile.mock.calls[0];
      return { photo, photoPath };
    };

    beforeEach(() => {
      vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co');
      vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
      toJpeg.mockResolvedValue(SMALL);
    });
    afterEach(() => vi.unstubAllEnvs());

    it('is left alone by a save that does not change it', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup({ teacher: UPLOADED });
      await screen.findByLabelText('Nombre');

      await save(user);

      await screen.findByText('Cambios guardados.');
      expect(photoSaved(teachersAdmin)).toEqual({ photo: undefined, photoPath: 'uuid.jpg' });
    });

    it('is reduced before it is uploaded with the profile', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup();
      const file = PNG();

      const input = await screen.findByLabelText('Foto (opcional)');
      expect(input).toHaveAccessibleDescription('Se ve mejor cuadrada, con la cara al centro.');
      expect(screen.queryByText('Foto actual. Sube otra si quieres cambiarla.')).not.toBeInTheDocument();
      await user.upload(input, file);
      await save(user);

      await screen.findByText('Cambios guardados.');
      expect(toJpeg).toHaveBeenCalledWith(file);
      expect(photoSaved(teachersAdmin)).toEqual({ photo: SMALL, photoPath: undefined });

      // The next save does not upload it again.
      await save(user);
      expect(teachersAdmin.updateProfile.mock.calls[1][0].photo).toBeUndefined();
    });

    it('is shown in the card and beside the field, and can be taken away', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup({ teacher: UPLOADED });
      const url = 'https://abc.supabase.co/storage/v1/object/public/teacher-photos/uuid.jpg';

      const card = await screen.findByRole('complementary', { name: 'Ana Pérez' });
      expect(card.querySelector('img')).toHaveAttribute('src', url);
      const strip = screen.getByText('Foto actual. Sube otra si quieres cambiarla.').parentElement;
      expect(strip.querySelector('img')).toHaveAttribute('src', url);

      await user.click(screen.getByRole('button', { name: 'Quitar la foto' }));
      expect(screen.queryByText('Foto actual. Sube otra si quieres cambiarla.')).not.toBeInTheDocument();
      await save(user);

      await screen.findByText('Cambios guardados.');
      expect(photoSaved(teachersAdmin)).toEqual({ photo: null, photoPath: 'uuid.jpg' });
    });

    it('is not taken away while another one is chosen to replace it', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup({ teacher: UPLOADED });

      await user.upload(await screen.findByLabelText('Foto (opcional)'), PNG());
      expect(screen.queryByRole('button', { name: 'Quitar la foto' })).not.toBeInTheDocument();
      await save(user);

      await screen.findByText('Cambios guardados.');
      expect(photoSaved(teachersAdmin)).toEqual({ photo: SMALL, photoPath: 'uuid.jpg' });
    });

    // The files of the repository stay as they are until one is uploaded over them.
    it('of the repository is shown without a way to take it away', async () => {
      setup({ teacher: { photo_path: null, image_key: 'ladies_mary.jpg' } });

      const strip = (await screen.findByText('Foto actual. Sube otra si quieres cambiarla.')).parentElement;
      expect(strip.querySelector('img').getAttribute('src')).toMatch(/ladies_mary/);
      expect(screen.queryByRole('button', { name: 'Quitar la foto' })).not.toBeInTheDocument();
    });

    it('that the browser cannot read is refused, and nothing is saved', async () => {
      const user = userEvent.setup();
      toJpeg.mockRejectedValue(new Error('unreadable'));
      const { teachersAdmin } = setup();

      await user.upload(await screen.findByLabelText('Foto (opcional)'), PNG());
      await save(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos leer esa foto. Elige una imagen JPG, PNG o WebP.');
      expect(teachersAdmin.updateProfile).not.toHaveBeenCalled();
    });

    it('is asked for in the words of a phone, on a phone', async () => {
      setup({ bar: document.body });

      expect(await screen.findByText('Elige la foto en tu teléfono')).toBeInTheDocument();
    });
  });

  it('adds and removes achievement rows', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByLabelText('Nombre');

    await user.click(screen.getByRole('button', { name: 'Quitar' }));
    await user.click(screen.getByRole('button', { name: 'Agregar logro' }));
    await user.type(screen.getByLabelText('Logro'), 'Finalista');
    await user.click(screen.getByRole('button', { name: 'Agregar logro' }));
    await user.click(screen.getAllByRole('button', { name: 'Quitar' })[1]);
    await save(user);

    await screen.findByText('Cambios guardados.');
    expect(teachersAdmin.updateProfile).toHaveBeenCalledWith(expect.objectContaining({
      achievements: [{ title: 'Finalista', year: null }],
    }));
  });

  it('rejects a social link that is not http or https and a bad birth date', async () => {
    const user = userEvent.setup();
    const { teachersAdmin } = setup();
    await screen.findByLabelText('Nombre');

    await fill(user, 'Instagram', `${'java'}script:alert(1)`);
    await fill(user, /^Nacimiento/, '1990-02-30');
    await save(user);

    expect(await screen.findByText(/empiece con http/)).toBeInTheDocument();
    expect(screen.getByText(/fecha válida/)).toBeInTheDocument();
    expect(teachersAdmin.updateProfile).not.toHaveBeenCalled();
  });

  it('shows the fixed message when the save fails', async () => {
    const user = userEvent.setup();
    setup({ overrides: { updateProfile: vi.fn(async () => fail('NETWORK')) } });
    await screen.findByLabelText('Nombre');

    await save(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión');
  });

  describe('delete', () => {
    it('is refused, with the reason, when a course uses the teacher', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup();
      await screen.findByLabelText('Nombre');

      await user.click(screen.getByRole('button', { name: 'Eliminar profesor' }));

      expect(await screen.findByText(/este profesor tiene cursos, clases o pagos registrados/)).toBeInTheDocument();
      expect(teachersAdmin.remove).not.toHaveBeenCalled();
    });

    it('names courses or payments when the database refuses the delete', async () => {
      const user = userEvent.setup();
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      setup({ id: 'bea-diaz', overrides: { remove: vi.fn(async () => fail('IN_USE')) } });
      await screen.findByLabelText('Nombre');

      await user.click(screen.getByRole('button', { name: 'Eliminar profesor' }));

      expect(await screen.findByText(/este profesor tiene cursos, clases o pagos registrados/)).toBeInTheDocument();
      window.confirm.mockRestore();
    });

    it('removes a teacher no course uses, once confirmed, and goes back to the list', async () => {
      const user = userEvent.setup();
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      const { teachersAdmin } = setup({ id: 'bea-diaz' });
      await screen.findByLabelText('Nombre');

      await user.click(screen.getByRole('button', { name: 'Eliminar profesor' }));

      expect(teachersAdmin.remove).toHaveBeenCalledWith('bea-diaz');
      expect(await screen.findByText('list page')).toBeInTheDocument();
      window.confirm.mockRestore();
    });
  });

  describe('the account link', () => {
    it('shows the linked member, or that there is none', async () => {
      setup({ links: [{ teacherId: 'ana-perez', profileId: 'p1' }] });

      expect(await screen.findByText(/Cuenta vinculada: Luis Gómez/)).toBeInTheDocument();
    });

    it('searches members and links the chosen one', async () => {
      const user = userEvent.setup();
      const { teachersAdmin, services } = setup({ id: 'bea-diaz' });

      await user.type(await screen.findByLabelText('Buscar cuenta por nombre o correo'), 'mara');
      await user.click(screen.getByRole('button', { name: 'Buscar' }));
      await user.click(await screen.findByRole('button', { name: 'Vincular Mara Ruiz' }));

      expect(services.membership.searchMembers).toHaveBeenLastCalledWith('mara');
      expect(teachersAdmin.link).toHaveBeenCalledWith({ teacherId: 'bea-diaz', profileId: 'p2' });
    });

    it('refuses an account already linked to another teacher, without asking the backend', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup({
        id: 'bea-diaz', links: [{ teacherId: 'ana-perez', profileId: 'p1' }],
      });

      await user.click(await screen.findByRole('button', { name: 'Buscar' }));
      await user.click(await screen.findByRole('button', { name: 'Vincular Luis Gómez' }));

      expect(await screen.findByText('Esa cuenta ya está vinculada a otro profesor.')).toBeInTheDocument();
      expect(teachersAdmin.link).not.toHaveBeenCalled();
    });

    it('explains a FORBIDDEN link as a missing privacy notice or email confirmation', async () => {
      const user = userEvent.setup();
      setup({ id: 'bea-diaz', overrides: { link: vi.fn(async () => fail('FORBIDDEN')) } });

      await user.click(await screen.findByRole('button', { name: 'Buscar' }));
      await user.click(await screen.findByRole('button', { name: 'Vincular Mara Ruiz' }));

      expect(await screen.findByText(/aceptado el aviso de privacidad y confirmado su correo/)).toBeInTheDocument();
    });

    it('unlinks the account and reads the links again', async () => {
      const user = userEvent.setup();
      const { teachersAdmin } = setup({ links: [{ teacherId: 'ana-perez', profileId: 'p1' }] });

      await user.click(await screen.findByRole('button', { name: 'Desvincular' }));

      expect(teachersAdmin.unlink).toHaveBeenCalledWith('ana-perez');
      await waitFor(() => expect(teachersAdmin.listAccountLinks).toHaveBeenCalledTimes(2));
    });
  });
});

describe('AdminTeacherDetail layout (odd/tasks/admin-polish S8)', () => {
  it('saves the profile from its own card and links the account from a separate card', async () => {
    setup();
    const profile = await screen.findByRole('region', { name: 'Perfil' });
    const account = screen.getByRole('region', { name: 'Cuenta' });
    expect(within(profile).getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument();
    expect(within(profile).getByLabelText('Nombre')).toHaveValue('Ana Pérez');
    expect(within(account).queryByRole('button', { name: 'Guardar cambios' })).not.toBeInTheDocument();
    expect(within(account).getByRole('searchbox')).toBeInTheDocument();
    expect(profile.contains(account) || account.contains(profile)).toBe(false);
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminTeacherDetail on a phone', () => {
  it('puts the way back first in the top bar, also while the teacher loads', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    setup({ bar });

    expect(within(bar).getAllByRole('link', { name: 'Volver a profesores' })).toHaveLength(1);
    expect(await within(bar).findByRole('button', { name: 'Eliminar profesor' })).toBeInTheDocument();
    expect(within(bar).getAllByRole('link', { name: 'Volver a profesores' })).toHaveLength(1);
    expect(within(bar).getByRole('link', { name: 'Volver a profesores' })).toHaveClass('admin-bar__back');
    bar.remove();
  });
});
