import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminPeopleMerge from './AdminPeopleMerge';

vi.mock('../../features/subscriptions/ui/admin/useCoursesCatalog', () => ({
  default: () => ({ status: 'ready', courses: [{ id: 'c-1', name: 'Bachata · Intermedio' }], holidays: [] }),
}));

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const person = (extra) => ({
  id: 'p-1',
  accountId: null,
  fullName: 'Ana Quispe',
  email: 'ana.quispe@example.test',
  phone: null,
  ...extra,
});
const GUEST = person({});
const ACCOUNT = person({
  id: 'p-2', accountId: 'a-2', fullName: 'Ana Quispe Mamani', phone: '+51945112233',
});
const ACCOUNT_2 = person({
  id: 'p-3', accountId: 'a-3', fullName: 'Ana Q.', email: 'ana.q@example.test', phone: '+51945112233',
});
const GUEST_2 = person({ id: 'p-4', fullName: 'Ana Quispe Bis', phone: '+51999000111' });
const match = (p, extra = {}) => ({
  id: p.id,
  accountId: p.accountId,
  fullName: p.fullName,
  emailMatches: true,
  phoneMatches: false,
  ...extra,
});

const SIGN_UPS = {
  'p-1': [{
    id: 's-1',
    status: 'pending',
    origin: 'single',
    singleClassName: 'Taller de giros de salsa',
    singleClassDay: '2026-12-12',
    expiresAt: '2027-01-01T00:00:00Z',
  }],
  'p-2': [{
    id: 's-2', status: 'confirmed', origin: 'package', packageName: 'Salsa + Bachata', expiresAt: null,
  }],
  'p-3': [{
    id: 's-3', status: 'confirmed', origin: 'course', expiresAt: null, plans: [{ courseId: 'c-1' }],
  }],
};

function Where() {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
}

function setup({
  people = [GUEST, ACCOUNT],
  matches = [match(ACCOUNT)],
  merge = vi.fn(async ({ keepId }) => ok({ id: keepId })),
  state,
  bar = null,
} = {}) {
  const peopleAdmin = {
    get: vi.fn(async (id) => {
      const found = [...people, GUEST_2, ACCOUNT_2].find((p) => p.id === id);
      return found ? ok(found) : fail('NOT_FOUND');
    }),
    findDuplicates: vi.fn(async () => ok(matches)),
    merge,
  };
  const subscriptionsAdmin = {
    list: vi.fn(async ({ personId }) => ok(SIGN_UPS[personId] ?? [])),
    listDetails: vi.fn(async ({ personId }) => ok(SIGN_UPS[personId] ?? [])),
  };
  render(
    <BackendContext.Provider
      value={{ enabled: true, services: { peopleAdmin, subscriptionsAdmin } }}
    >
      <MemoryRouter initialEntries={[{ pathname: '/admin/people/p-1/merge', state }]}>
        <Where />
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/people/:personId/merge" element={<AdminPeopleMerge />} />
            <Route path="/admin/people/:personId" element={<p>Ficha</p>} />
            <Route path="/admin/subscriptions" element={<p>Inscripciones</p>} />
          </Routes>
        </AdminBarContext.Provider>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return { peopleAdmin, merge, user: userEvent.setup() };
}

const where = () => screen.getByTestId('where').textContent;
const unir = () => screen.getByRole('button', { name: 'Unir' });

describe('AdminPeopleMerge: the review', () => {
  it('looks for the other record by the email and phone of the flagged person, excluding itself', async () => {
    const { peopleAdmin } = setup({ people: [person({ phone: '+51945112233' }), ACCOUNT] });
    await screen.findByRole('heading', { name: 'Unir personas' });
    expect(peopleAdmin.findDuplicates).toHaveBeenCalledWith({
      email: 'ana.quispe@example.test', phone: '+51945112233', excludeId: 'p-1',
    });
  });

  it('shows why they match, both records and what happens, as the mockup says', async () => {
    setup();
    await screen.findByText('Mismo correo: ana.quispe@example.test');
    expect(screen.getByText('Una inscripción sin cuenta parece de alguien que ya existe. Nada se une solo: lo decides tú.')).toBeInTheDocument();

    const keeps = screen.getByRole('region', { name: 'Se queda' });
    expect(keeps).toHaveTextContent('Ana Quispe Mamani');
    expect(keeps).toHaveTextContent('Con cuenta');
    expect(keeps).toHaveTextContent('+51 945 112 233');
    expect(keeps).toHaveTextContent('Salsa + Bachata');
    expect(keeps).toHaveTextContent('Confirmada');
    expect(keeps).toHaveTextContent('Esta ficha se conserva, con su cuenta.');

    const joins = screen.getByRole('region', { name: 'Se une a ella' });
    expect(joins).toHaveTextContent('Ana Quispe');
    expect(joins).toHaveTextContent('Sin cuenta');
    expect(joins).toHaveTextContent('Sin teléfono');
    expect(joins).toHaveTextContent('Taller de giros de salsa · sáb 12 de diciembre');
    expect(joins).toHaveTextContent('Pendiente');
    expect(joins).toHaveTextContent('Esta ficha desaparece al unir.');

    const effects = screen.getByRole('region', { name: 'Qué pasa al unir' });
    expect(within(effects).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Se queda la persona con cuenta: Ana Quispe Mamani.',
      'La inscripción a «Taller de giros de salsa» pasa a su ficha, con su estado y su pago.',
      'Su correo y su teléfono no cambian. Si la otra ficha tuviera un dato que ella no tiene, se lo suma.',
      'La ficha sin cuenta desaparece.',
    ]);
    expect(unir()).toBeEnabled();
    expect(screen.getByText('Se pide confirmar antes de unir. No se puede deshacer.')).toBeInTheDocument();
  });

  it('says there is no other record when none matches any more', async () => {
    setup({ matches: [] });
    expect(await screen.findByText(/No encontramos otra persona con el mismo correo o teléfono/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Unir' })).not.toBeInTheDocument();
  });

  it('lets the admin pick one of several matches and shows that one', async () => {
    const second = match(GUEST_2, { emailMatches: false, phoneMatches: true });
    const { user } = setup({ matches: [match(ACCOUNT), second] });
    await screen.findByRole('region', { name: 'Se queda' });
    await user.click(screen.getByRole('radio', { name: /Ana Quispe Bis/ }));
    expect(await screen.findByText('Se queda la ficha existente: Ana Quispe Bis.')).toBeInTheDocument();
  });

  it('the back link and Cancelar return to where the admin came from', async () => {
    const { user } = setup({ state: { back: { to: '/admin/subscriptions?status=pending', label: 'Volver a inscripciones' } } });
    await user.click(await screen.findByRole('link', { name: 'Volver a inscripciones' }));
    expect(where()).toBe('/admin/subscriptions?status=pending');
  });
});

describe('AdminPeopleMerge: joining', () => {
  it('asks first, with "No se puede deshacer", and Volver joins nothing', async () => {
    const { user, merge } = setup();
    await user.click(await screen.findByRole('button', { name: 'Unir' }));
    const dialog = screen.getByRole('alertdialog', { name: '¿Unir a Ana Quispe con Ana Quispe Mamani?' });
    expect(dialog).toHaveTextContent('La inscripción a «Taller de giros de salsa» pasa a la ficha de Ana Quispe Mamani y la ficha sin cuenta desaparece. No se puede deshacer.');
    await user.click(within(dialog).getByRole('button', { name: 'Volver' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(merge).not.toHaveBeenCalled();
  });

  it('joins keeping the account side and opens the surviving person', async () => {
    const { user, merge } = setup();
    await user.click(await screen.findByRole('button', { name: 'Unir' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, unir' }));
    expect(merge).toHaveBeenCalledWith({ keepId: 'p-2', dropId: 'p-1' });
    expect(await screen.findByText('Ficha')).toBeInTheDocument();
    expect(where()).toBe('/admin/people/p-2');
  });

  it('maps a 23514 from the server to the own-account message and keeps the page', async () => {
    const { user } = setup({ merge: vi.fn(async () => fail('INVALID')) });
    await user.click(await screen.findByRole('button', { name: 'Unir' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, unir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede unir: tiene su propia cuenta.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks the admin to reject one of the two sign-ups on a 23505', async () => {
    const { user } = setup({ merge: vi.fn(async () => fail('DUPLICATE')) });
    await user.click(await screen.findByRole('button', { name: 'Unir' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, unir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Rechaza una de las dos inscripciones y vuelve a intentarlo.');
  });

  it('says a generic failure for any other error', async () => {
    const { user } = setup({ merge: vi.fn(async () => fail('NETWORK')) });
    await user.click(await screen.findByRole('button', { name: 'Unir' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, unir' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay conexión.');
  });
});

describe('AdminPeopleMerge: two accounts', () => {
  it('says they cannot be joined and leaves Unir disabled', async () => {
    const { merge } = setup({
      people: [{ ...ACCOUNT, id: 'p-1' }, ACCOUNT_2],
      matches: [match(ACCOUNT_2, { emailMatches: false, phoneMatches: true })],
    });
    expect(await screen.findByText('No se pueden unir dos personas que ya tienen cuenta.')).toBeInTheDocument();
    expect(screen.getByText('Cada una conserva la suya. Solo se une una inscripción sin cuenta con una persona que sí la tiene.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'La otra persona' })).toHaveTextContent('No se puede unir: tiene su propia cuenta.');
    expect(screen.getByText('Mismo teléfono: +51 945 112 233')).toBeInTheDocument();
    expect(unir()).toBeDisabled();
    expect(screen.queryByRole('region', { name: 'Qué pasa al unir' })).not.toBeInTheDocument();
    expect(merge).not.toHaveBeenCalled();
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminPeopleMerge on a phone', () => {
  it('puts the way back, the title and its description in the top bar', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    setup({ bar });

    expect(await within(bar).findByRole('link', { name: 'Volver a personas' })).toHaveAttribute('href', '/admin/people');
    expect(within(bar).getByRole('heading', { level: 1, name: 'Unir personas' })).toBeInTheDocument();
    expect(within(bar).getByText(/Nada se une solo/)).toBeInTheDocument();
    const page = screen.getByRole('region', { name: 'Unir personas' });
    expect(within(page).queryByRole('link', { name: 'Volver a personas' })).not.toBeInTheDocument();
    expect(within(page).queryByRole('heading', { name: 'Unir personas' })).not.toBeInTheDocument();
  });
});
