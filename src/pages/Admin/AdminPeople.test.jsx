import {
  cleanup, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminPeople from './AdminPeople';

vi.mock('../../features/subscriptions/ui/admin/useCoursesCatalog', () => ({
  default: () => ({ status: 'ready', courses: [{ id: 'c1', name: 'Bachata · Intermedio' }], holidays: [] }),
}));

const person = (over) => ({
  id: 'p1',
  accountId: null,
  fullName: 'Rosa Huamán Torres',
  firstName: 'Rosa',
  lastName: 'Huamán Torres',
  email: null,
  phone: '+51987654321',
  dni: null,
  marketingGranted: false,
  isActive: false,
  hasMatch: false,
  ...over,
});
const ROSA = person({});
const ANA = person({
  id: 'p2',
  accountId: 'a2',
  fullName: 'Ana Quispe Mamani',
  firstName: 'Ana',
  lastName: 'Quispe Mamani',
  email: 'ana.quispe@example.test',
  phone: null,
  isActive: true,
  marketingGranted: true,
});
const HUGO = person({
  id: 'p3', fullName: 'Hugo Campos Tello', firstName: 'Hugo', lastName: 'Campos Tello', hasMatch: true, email: 'hugo@example.test',
});

function FileStub() {
  const { state } = useLocation();
  return <p data-testid="file-state">{JSON.stringify(state?.back ?? null)}</p>;
}

function renderPage(over = {}, path = '/admin/people', subscriptionsAdmin = undefined, bar = null) {
  const peopleAdmin = {
    search: vi.fn(async () => ({ ok: true, data: [ROSA, ANA, HUGO] })),
    get: vi.fn(async (id) => ({ ok: true, data: [ROSA, ANA, HUGO].find((p) => p.id === id) })),
    findDuplicates: vi.fn(async () => ({ ok: true, data: [] })),
    save: vi.fn(async () => ({ ok: true, data: { id: 'new' } })),
    remove: vi.fn(async () => ({ ok: true, data: null })),
    listMatches: vi.fn(async () => ({
      ok: true,
      data: [{
        personId: 'p3', personFullName: 'Hugo Campos Tello', accountPersonId: 'p9', accountId: 'a9', accountFullName: 'Hugo Campos', email: 'hugo@example.test',
      }],
    })),
    link: vi.fn(async () => ({ ok: true, data: { id: 'p9' } })),
    ...over,
  };
  render(
    <BackendContext.Provider
      value={{ enabled: true, services: { peopleAdmin, subscriptionsAdmin } }}
    >
      <MemoryRouter initialEntries={[path]}>
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/people" element={<AdminPeople />} />
            <Route path="/admin/people/:personId" element={<FileStub />} />
            <Route path="/admin/people/:personId/merge" element={<FileStub />} />
          </Routes>
        </AdminBarContext.Provider>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return peopleAdmin;
}

const dialog = () => screen.getByRole('dialog', { name: /persona|editar|coincidencia/i });

describe('AdminPeople: the file goes back here', () => {
  it('passes the list address, search and filters kept, to the file opened from the name', async () => {
    const user = userEvent.setup();
    renderPage({}, '/admin/people?q=ana');
    await user.click(await screen.findByRole('link', { name: 'Ana Quispe Mamani' }));

    expect(JSON.parse((await screen.findByTestId('file-state')).textContent))
      .toEqual({ to: '/admin/people?q=ana', label: 'Volver a personas' });
  });
});

describe('AdminPeople: possible duplicate', () => {
  const FLAGGED = {
    ...ROSA, id: 'p4', fullName: 'Ana Quispe', possibleDuplicate: true,
  };

  it('flags only the guests that may be duplicates, with a Revisar link to the merge page that comes back here', async () => {
    const user = userEvent.setup();
    renderPage({ search: vi.fn(async () => ({ ok: true, data: [ROSA, FLAGGED] })) }, '/admin/people?q=ana');
    const row = (await screen.findByText('Ana Quispe')).closest('tr');
    expect(row).toHaveTextContent('Posible duplicado');
    expect(screen.getByText('Rosa Huamán Torres').closest('tr')).not.toHaveTextContent('Posible duplicado');
    await user.click(within(row).getByRole('link', { name: 'Revisar el posible duplicado de Ana Quispe' }));
    expect(JSON.parse((await screen.findByTestId('file-state')).textContent))
      .toEqual({ to: '/admin/people?q=ana', label: 'Volver a personas' });
  });
});

describe('AdminPeople', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  it('lists the people, with and without an account, each row linking to the person file', async () => {
    renderPage();

    const section = await screen.findByRole('region', { name: 'Personas' });
    expect(section).toHaveTextContent('3 personas');
    const row = within(section).getByText('Ana Quispe Mamani').closest('tr');
    expect(row).toHaveTextContent('ana.quispe@example.test');
    expect(row).toHaveTextContent('Con cuenta');
    expect(row).toHaveTextContent('Membresía vigente');
    expect(within(section).getByText('Rosa Huamán Torres').closest('tr')).toHaveTextContent('Sin cuenta');
    expect(within(section).getByText('Rosa Huamán Torres').closest('tr')).toHaveTextContent('+51 987 654 321');
    expect(within(section).getByText('Rosa Huamán Torres').closest('tr')).toHaveTextContent('Sin suscripción ni membresía');
    expect(within(section).getByRole('link', { name: 'Ana Quispe Mamani' })).toHaveAttribute('href', '/admin/people/p2');
  });

  it('shows what each person has now: pending and confirmed subscriptions, then the pass', async () => {
    const ok = (data) => Promise.resolve({ ok: true, data });
    renderPage({}, '/admin/people', {
      list: vi.fn(() => ok([
        {
          id: 's1', personId: 'p2', status: 'confirmed', origin: 'course', packageName: null,
        },
        {
          id: 's2', personId: 'p2', status: 'pending', origin: 'package', packageName: 'Salsa + Bachata',
        },
        {
          id: 's3', personId: 'p1', status: 'rejected', origin: 'course', packageName: null,
        },
      ])),
      listDetails: vi.fn(() => ok([
        { id: 's1', expiresAt: null, plans: [{ courseId: 'c1' }] },
        { id: 's2', expiresAt: null, plans: [] },
        { id: 's3', expiresAt: null, plans: [{ courseId: 'c1' }] },
      ])),
    });

    const row = (await screen.findByText('Bachata · Intermedio')).closest('tr');
    expect(row).toHaveTextContent('Bachata · IntermedioConfirmada');
    expect(row).toHaveTextContent('Salsa + BachataPendiente');
    expect(row).toHaveTextContent('Membresía vigente');
    expect(screen.getByText('Rosa Huamán Torres').closest('tr')).toHaveTextContent('Sin suscripción ni membresía');
  });

  it('keeps the plain column when the subscriptions cannot be read', async () => {
    renderPage({}, '/admin/people', {
      list: vi.fn(() => Promise.reject(new Error('down'))),
      listDetails: vi.fn(() => Promise.reject(new Error('down'))),
    });

    expect((await screen.findByText('Ana Quispe Mamani')).closest('tr')).toHaveTextContent('Membresía vigente');
  });

  it('searches right away with the Buscar button', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Ana Quispe Mamani');
    admin.search.mockClear();

    await user.click(screen.getByRole('button', { name: 'Buscar' }));

    await waitFor(() => expect(admin.search).toHaveBeenCalledWith(''));
  });

  it('shows the rows as cards on a phone', async () => {
    renderPage();
    await screen.findByText('Ana Quispe Mamani');

    expect(document.querySelector('.data-table--stacked')).not.toBeNull();
  });

  it('searches by what the administrator types', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Ana Quispe Mamani');
    expect(admin.search).toHaveBeenCalledWith('');

    await user.type(screen.getByRole('searchbox', { name: 'Buscar por nombre, correo o teléfono' }), 'ana');

    await waitFor(() => expect(admin.search).toHaveBeenLastCalledWith('ana'));
  });

  it('says so when nobody matches, and when the list cannot be read, and retries', async () => {
    const search = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
      .mockResolvedValueOnce({ ok: true, data: [] });
    const user = userEvent.setup();
    renderPage({ search });

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar las personas');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('No hay personas que coincidan.')).toBeInTheDocument();
  });

  it('creates a person from the first and last name alone, leaving the consent as it is', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Ana Quispe Mamani');

    await user.click(screen.getByRole('button', { name: 'Nueva persona' }));
    await user.type(within(dialog()).getByLabelText(/^Nombre/), '  Carla ');
    await user.type(within(dialog()).getByLabelText(/^Apellido/), 'Paz');
    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));

    await waitFor(() => expect(admin.save).toHaveBeenCalledWith({
      firstName: 'Carla', lastName: 'Paz', phone: null, dni: null, email: null, marketing: null,
    }));
    await waitFor(() => expect(admin.search).toHaveBeenCalledTimes(2));
  });

  it('shows every error at once and writes nothing', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Ana Quispe Mamani');
    await user.click(screen.getByRole('button', { name: 'Nueva persona' }));
    await user.type(within(dialog()).getByLabelText(/^Teléfono/), '12');
    await user.type(within(dialog()).getByLabelText(/^DNI/), '123');
    await user.type(within(dialog()).getByLabelText(/^Correo/), 'sin-arroba');

    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));

    const errors = within(dialog()).getAllByRole('alert').map((e) => e.textContent);
    expect(errors).toEqual([
      'Escribe el nombre.',
      'Escribe el apellido.',
      'Escribe un teléfono válido.',
      'El DNI debe tener 8 números.',
      'Escribe un correo válido.',
    ]);
    expect(admin.save).not.toHaveBeenCalled();
  });

  it('warns about a possible duplicate with a link to the file, and saves on the second try', async () => {
    const user = userEvent.setup();
    const findDuplicates = vi.fn(async () => ({
      ok: true,
      data: [{
        id: 'p1', accountId: null, fullName: 'Rosa Huamán Torres', emailMatches: false, phoneMatches: true,
      }],
    }));
    const admin = renderPage({ findDuplicates });
    await screen.findByText('Ana Quispe Mamani');
    await user.click(screen.getByRole('button', { name: 'Nueva persona' }));
    await user.type(within(dialog()).getByLabelText(/^Nombre/), 'Rosa');
    await user.type(within(dialog()).getByLabelText(/^Apellido/), 'Huamán');
    await user.type(within(dialog()).getByLabelText(/^Teléfono/), '987654321');

    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));

    expect(await within(dialog()).findByText('Posible duplicado')).toBeInTheDocument();
    expect(within(dialog()).getByText(/Ya existe una persona con este teléfono\. Puedes guardar igual/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('link', { name: 'Ver la ficha de Rosa Huamán Torres' })).toHaveAttribute('href', '/admin/people/p1');
    expect(findDuplicates).toHaveBeenCalledWith({ email: null, phone: '987654321', excludeId: undefined });
    expect(admin.save).not.toHaveBeenCalled();

    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));

    await waitFor(() => expect(admin.save).toHaveBeenCalledTimes(1));
  });

  it('edits a person with an id, and an account person only changes phone, DNI and consent', async () => {
    const user = userEvent.setup();
    const admin = renderPage({}, '/admin/people?edit=p2');
    await screen.findByRole('dialog', { name: 'Editar Ana Quispe Mamani' });

    expect(within(dialog()).getByLabelText(/^Nombre/)).toBeDisabled();
    await user.type(within(dialog()).getByLabelText(/^Teléfono/), '987654321');
    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));

    await waitFor(() => expect(admin.save).toHaveBeenCalledWith({
      id: 'p2', firstName: null, lastName: null, phone: '987654321', dni: null, email: null, marketing: null,
    }));
    expect(admin.findDuplicates).toHaveBeenCalledWith({ email: null, phone: '987654321', excludeId: 'p2' });
  });

  it('grants, withdraws or leaves the marketing consent, by what changed', async () => {
    const user = userEvent.setup();
    let admin = renderPage({}, '/admin/people?edit=p1');
    await screen.findByRole('dialog', { name: 'Editar Rosa Huamán Torres' });
    const box = () => within(dialog()).getByRole('checkbox', {
      name: 'Acepta recibir novedades y promociones de la academia por WhatsApp o correo.',
    });

    expect(box()).not.toBeChecked();
    await user.click(box());
    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));
    await waitFor(() => expect(admin.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p1', marketing: true })));

    cleanup();
    admin = renderPage({}, '/admin/people?edit=p2');
    await screen.findByRole('dialog', { name: 'Editar Ana Quispe Mamani' });
    expect(box()).toBeChecked();
    await user.click(box());
    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));
    await waitFor(() => expect(admin.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p2', marketing: false })));
  });

  it('deletes a person without an account after a confirmation, and only then', async () => {
    const user = userEvent.setup();
    renderPage({}, '/admin/people?edit=p2');
    await screen.findByRole('dialog', { name: 'Editar Ana Quispe Mamani' });
    expect(within(dialog()).queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();

    cleanup();
    const admin = renderPage({}, '/admin/people?edit=p1');
    await screen.findByRole('dialog', { name: 'Editar Rosa Huamán Torres' });
    window.confirm.mockReturnValueOnce(false);
    await user.click(within(dialog()).getByRole('button', { name: 'Eliminar' }));
    expect(admin.remove).not.toHaveBeenCalled();
    await user.click(within(dialog()).getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => expect(admin.remove).toHaveBeenCalledWith('p1'));
  });

  it('offers the possible match of a row, and links it only after the administrator confirms', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    await screen.findByText('Hugo Campos Tello');
    expect(screen.getAllByRole('button', { name: /Posible coincidencia/ })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Posible coincidencia: vincular Hugo Campos Tello' }));

    expect(admin.listMatches).toHaveBeenCalledWith('p3');
    const panel = await screen.findByRole('dialog', { name: 'Posible coincidencia' });
    expect(panel).toHaveTextContent('Hugo Campos');
    expect(panel).toHaveTextContent('hugo@example.test');
    window.confirm.mockReturnValueOnce(false);
    await user.click(within(panel).getByRole('button', { name: 'Vincular con Hugo Campos' }));
    expect(admin.link).not.toHaveBeenCalled();
    await user.click(within(panel).getByRole('button', { name: 'Vincular con Hugo Campos' }));

    await waitFor(() => expect(admin.link).toHaveBeenCalledWith({ personId: 'p3', accountPersonId: 'p9' }));
    await waitFor(() => expect(admin.search).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['OVERLAP', 'No se pueden vincular todavía: las dos tienen una inscripción pendiente o confirmada a la misma clase suelta o al mismo ciclo. Rechaza una de las dos inscripciones y vuelve a intentarlo.'],
    ['DUPLICATE', 'Esa persona ya tiene una cuenta.'],
  ])('says why a link was refused (%s) and keeps the panel open', async (code, message) => {
    const user = userEvent.setup();
    renderPage({ link: vi.fn(async () => ({ ok: false, code })) });
    await screen.findByText('Hugo Campos Tello');

    await user.click(screen.getByRole('button', { name: 'Posible coincidencia: vincular Hugo Campos Tello' }));
    const panel = await screen.findByRole('dialog', { name: 'Posible coincidencia' });
    await user.click(within(panel).getByRole('button', { name: 'Vincular con Hugo Campos' }));

    expect(await within(panel).findByText(message)).toBeInTheDocument();
  });

  it('says under the panel title which fields a new person needs, or who edits an account', async () => {
    const user = userEvent.setup();
    renderPage({}, '/admin/people?edit=p2');
    await screen.findByRole('dialog', { name: /^Editar/ });
    expect(within(dialog()).getByText('Esta persona tiene cuenta: su nombre y su correo los cambia ella.').closest('header'))
      .not.toBeNull();
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'Nueva persona' }));
    expect(within(dialog()).getByText('Solo el nombre y el apellido son obligatorios.').closest('header'))
      .not.toBeNull();
  });

  it('opens the form of the person named by ?edit=', async () => {
    renderPage({}, '/admin/people?edit=p3');

    const panel = await screen.findByRole('dialog', { name: 'Editar Hugo Campos Tello' });
    expect(within(panel).getByLabelText(/^Nombre/)).toHaveValue('Hugo');
  });

  it('goes back to the file after a save or a close when the edit came from it', async () => {
    const user = userEvent.setup();
    const admin = renderPage({}, '/admin/people?edit=p1&from=file');
    await screen.findByRole('dialog', { name: 'Editar Rosa Huamán Torres' });
    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));
    await waitFor(() => expect(admin.save).toHaveBeenCalled());
    expect(await screen.findByTestId('file-state')).toBeInTheDocument();
  });

  it('gives the file back its own "Volver" after a save', async () => {
    const user = userEvent.setup();
    const back = { to: '/admin/people?q=rosa', label: 'Volver a personas' };
    const admin = renderPage({}, { pathname: '/admin/people', search: '?edit=p1&from=file', state: { back } });
    await screen.findByRole('dialog', { name: 'Editar Rosa Huamán Torres' });
    await user.click(within(dialog()).getByRole('button', { name: 'Guardar persona' }));
    await waitFor(() => expect(admin.save).toHaveBeenCalled());

    expect(await screen.findByTestId('file-state')).toHaveTextContent(JSON.stringify(back));
  });

  it('goes back to the file when the panel is closed, and stays on the list without from=file', async () => {
    const user = userEvent.setup();
    renderPage({}, '/admin/people?edit=p1&from=file');
    await screen.findByRole('dialog', { name: 'Editar Rosa Huamán Torres' });
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByTestId('file-state')).toBeInTheDocument();
  });

  it('stays on the list when a plain ?edit= closes', async () => {
    const user = userEvent.setup();
    renderPage({}, '/admin/people?edit=p1');
    await screen.findByRole('dialog', { name: 'Editar Rosa Huamán Torres' });
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByTestId('file-state')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Personas' })).toBeInTheDocument();
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminPeople on a phone', () => {
  it('puts the title, how many people there are and "Nueva persona" in the top bar', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    renderPage({}, '/admin/people', undefined, bar);

    expect(within(bar).getByRole('heading', { level: 1, name: 'Personas' })).toBeInTheDocument();
    expect(await within(bar).findByText('3 personas')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'Personas' });
    expect(within(list).queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(within(list).queryByRole('button', { name: 'Nueva persona' })).not.toBeInTheDocument();

    expect(within(bar).getByRole('button', { name: 'Nueva persona' })).toHaveAttribute('data-creates');
    await userEvent.setup().click(within(bar).getByRole('button', { name: 'Nueva persona' }));
    expect(await screen.findByRole('dialog', { name: 'Nueva persona' })).toBeInTheDocument();
  });
});
