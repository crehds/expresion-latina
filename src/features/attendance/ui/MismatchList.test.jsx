import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import MismatchList from './MismatchList';

const TITLE = 'Clases que cambiaron: a quién avisar';

const row = (overrides = {}) => ({
  memberId: 'm-1',
  fullName: 'Ana Perez',
  classDate: '2026-10-28',
  startTime: '23:30',
  endTime: '00:30',
  genreId: 'salsa',
  roomKey: 'sala-1',
  genreName: 'Salsa',
  roomLabel: 'Sala 1',
  ...overrides,
});

// Beto in the same class as Ana; Carla in a Bachata class the day before.
const ROWS = [
  row(),
  row({ memberId: 'm-2', fullName: 'Beto Ruiz' }),
  row({
    memberId: 'm-3',
    fullName: 'Carla Díaz',
    classDate: '2026-10-27',
    startTime: '18:00',
    endTime: '19:00',
    genreId: 'bachata',
    genreName: 'Bachata',
    roomKey: 'sala-2',
    roomLabel: 'Sala 2',
  }),
];

// The people the confirmations' accounts belong to: account id to person id.
const PEOPLE = new Map([['m-1', 'p-1'], ['m-2', 'p-2'], ['m-3', 'p-3']]);

const renderList = (rows = ROWS, personIds = PEOPLE) => render(
  <MemoryRouter>
    <MismatchList rows={rows} personIds={personIds} />
  </MemoryRouter>,
);

// What a page reached from a name receives from the router.
function Arrived() {
  const { pathname, state } = useLocation();
  return <p data-testid="arrived">{`${pathname} ${JSON.stringify(state)}`}</p>;
}

// The classes of the section, each an item of its outer list.
const classes = () => [...document.querySelectorAll('.mismatch-list__class')];
// The one-line button of a class: folded at first.
const fold = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const openAll = async () => {
  await Promise.all(screen.getAllByRole('button', { expanded: false }).map((b) => userEvent.click(b)));
};
const copyButton = (name) => screen.getByRole('button', { name });
// jsdom has no clipboard: each test sets the one the browser would have, or none.
const useClipboard = (clipboard) => Object.defineProperty(window.navigator, 'clipboard', {
  value: clipboard, configurable: true,
});

describe('MismatchList', () => {
  afterEach(() => {
    delete window.navigator.clipboard;
  });

  it('is a region named by its level 3 title, with a line that says what it is for', () => {
    renderList();

    const region = screen.getByRole('region', { name: TITLE });
    expect(within(region).getByRole('heading', { level: 3, name: TITLE })).toBeInTheDocument();
    expect(within(region).getByText(
      'Confirmaciones de clases que ya no están en el horario porque se cancelaron o se movieron. '
      + 'Comunícate con estos miembros para llegar a un acuerdo.',
    )).toBeInTheDocument();
  });

  it('in the phone sheet, leaves the title to the sheet and keeps the line that says what it is for', () => {
    render(
      <MemoryRouter>
        <MismatchList rows={ROWS} inSheet />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('heading', { name: TITLE })).not.toBeInTheDocument();
    expect(screen.getByText(/^Confirmaciones de clases que ya no están en el horario/)).toBeInTheDocument();
    // The amber summary sits under the line, as the phone mockup draws it.
    expect(screen.getByText('Ya no están en el horario · 2 clases · 3 personas')).toBeInTheDocument();
    expect(document.querySelector('.mismatch-list')).toHaveClass('mismatch-list--sheet');
    expect(classes()).toHaveLength(2);
  });

  it('says in amber, next to the title, how many classes and people are no longer in the schedule', () => {
    renderList();

    const title = screen.getByRole('heading', { level: 3, name: TITLE });
    expect(title.parentElement).toContainElement(
      screen.getByText('Ya no están en el horario · 2 clases · 3 personas'),
    );
  });

  it('folds each class into one line: genre, when, people and a chevron, all folded at first', () => {
    renderList();

    const [bachata, salsa] = classes();
    expect(within(bachata).getByText('Bachata')).toBeInTheDocument();
    expect(within(bachata).getByText('27 de octubre de 2026 · 18:00 a 19:00 · Sala 2')).toBeInTheDocument();
    expect(within(bachata).getByText('1 persona')).toBeInTheDocument();
    expect(within(salsa).getByText('Salsa')).toBeInTheDocument();
    expect(within(salsa).getByText('28 de octubre de 2026 · 23:30 a 00:30 · Sala 1')).toBeInTheDocument();
    expect(within(salsa).getByText('2 personas')).toBeInTheDocument();
    screen.getAllByRole('button', { expanded: false }).forEach((b) => (
      expect(b).toHaveAttribute('aria-expanded', 'false')));
    expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(2);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Copiar nombres/ })).not.toBeInTheDocument();
  });

  it('opens a class on its line and folds it again, showing the names and the copy button', async () => {
    renderList();

    await userEvent.click(fold('Salsa'));

    expect(fold('Salsa')).toHaveAttribute('aria-expanded', 'true');
    expect(fold('Bachata')).toHaveAttribute('aria-expanded', 'false');
    const list = screen.getByRole('list', { name: 'Salsa 28 de octubre de 2026 · 23:30 a 00:30 · Sala 1' });
    expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual(['Ana Perez', 'Beto Ruiz']);
    expect(screen.getByRole('button', { name: /^Copiar nombres de Salsa/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Copiar nombres de Bachata/ })).not.toBeInTheDocument();

    await userEvent.click(fold('Salsa'));

    expect(fold('Salsa')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('links each name to the person file, not to the member page', async () => {
    renderList();
    await openAll();

    const list = screen.getByRole('list', { name: 'Salsa 28 de octubre de 2026 · 23:30 a 00:30 · Sala 1' });
    const links = within(list).getAllByRole('link');
    expect(links[0]).toHaveAttribute('href', '/admin/people/p-1');
    expect(links[1]).toHaveAttribute('href', '/admin/people/p-2');
    expect(document.querySelector('a[href^="/admin/members"]')).toBeNull();
  });

  it('carries where the user came from, so the person file can say "Volver a asistencia"', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/attendance?dias=2026-10-21']}>
        <Routes>
          <Route path="/admin/attendance" element={<MismatchList rows={ROWS} personIds={PEOPLE} />} />
          <Route path="*" element={<Arrived />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.click(fold('Salsa'));

    await userEvent.click(screen.getByRole('link', { name: 'Beto Ruiz' }));

    expect(screen.getByTestId('arrived')).toHaveTextContent(
      '/admin/people/p-2 {"back":{"to":"/admin/attendance?dias=2026-10-21","label":"Volver a asistencia"}}',
    );
  });

  it('shows a name with no person file as plain text, not a link', async () => {
    renderList(ROWS, new Map([['m-1', 'p-1']]));
    await openAll();

    const list = screen.getByRole('list', { name: 'Salsa 28 de octubre de 2026 · 23:30 a 00:30 · Sala 1' });
    expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual(['Ana Perez']);
    expect(within(list).getByText('Beto Ruiz')).toBeInTheDocument();
    expect(within(list).getByText('Beto Ruiz').closest('a')).toBeNull();
  });

  it('words a member without a name neutrally, still linked to the person file', async () => {
    renderList([row({ fullName: null })]);
    await openAll();

    expect(screen.getByRole('link', { name: 'Miembro sin nombre' })).toHaveAttribute('href', '/admin/people/p-1');
  });

  it('keeps the class when its stored date cannot be written', async () => {
    renderList([row({ classDate: '2026-02-30' })]);

    expect(screen.getByText('Fecha no disponible · 23:30 a 00:30 · Sala 1')).toBeInTheDocument();
    await openAll();
    expect(copyButton('Copiar nombres de Salsa, Fecha no disponible, 23:30')).toBeInTheDocument();
  });

  it('shows nothing of a member but the name, not even in a link', async () => {
    const { container } = renderList([row({ email: 'ana@example.test', phone: '+51 999 888 777' })]);
    await openAll();

    expect(container.innerHTML).not.toMatch(/ana@example\.test|999 888 777|mailto:|tel:/);
  });

  it('copies the names of a class, one per line, and says so', async () => {
    const writeText = vi.fn(async () => {});
    useClipboard({ writeText });
    renderList();
    await openAll();

    await userEvent.click(copyButton('Copiar nombres de Salsa, miércoles, 28 de octubre, 23:30'));

    expect(writeText).toHaveBeenCalledWith('Ana Perez\nBeto Ruiz');
    await waitFor(() => expect(within(classes()[1]).getByRole('status')).toHaveTextContent('Nombres copiados'));
    expect(within(classes()[1]).getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(within(classes()[0]).getByRole('status')).toBeEmptyDOMElement();
  });

  it.each([
    ['the clipboard refuses', () => ({ writeText: vi.fn(async () => { throw new Error('denied'); }) })],
    ['the browser has no clipboard', () => undefined],
  ])('says the names could not be copied when %s', async (_label, clipboard) => {
    useClipboard(clipboard());
    renderList();
    await openAll();

    await userEvent.click(copyButton('Copiar nombres de Bachata, martes, 27 de octubre, 18:00'));

    await waitFor(() => expect(within(classes()[0]).getByRole('status'))
      .toHaveTextContent('No pudimos copiar los nombres. Selecciónalos en la lista.'));
  });

  it('renders nothing when there is nothing that stopped matching', () => {
    const { container } = renderList([]);

    expect(container).toBeEmptyDOMElement();
  });
});
