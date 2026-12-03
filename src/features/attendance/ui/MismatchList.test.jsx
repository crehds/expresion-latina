import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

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

const renderList = (rows = ROWS) => render(
  <MemoryRouter>
    <MismatchList rows={rows} />
  </MemoryRouter>,
);

// The classes of the section, each an item of its outer list.
const classes = () => [...document.querySelectorAll('.mismatch-list__class')];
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
    expect(document.querySelector('.mismatch-list')).toHaveClass('mismatch-list--sheet');
    expect(classes()).toHaveLength(2);
  });

  it('groups the confirmations by class, in date and time order, each with its header and count', () => {
    renderList();

    const [bachata, salsa] = classes();
    expect(within(bachata).getByRole('heading', { level: 4, name: 'Bachata' })).toBeInTheDocument();
    expect(within(bachata).getByText('27 de octubre de 2026 · 18:00 a 19:00 · Sala 2')).toBeInTheDocument();
    expect(within(bachata).getByText('Ya no está en el horario · 1 persona')).toBeInTheDocument();
    expect(within(salsa).getByRole('heading', { level: 4, name: 'Salsa' })).toBeInTheDocument();
    expect(within(salsa).getByText('28 de octubre de 2026 · 23:30 a 00:30 · Sala 1')).toBeInTheDocument();
    expect(within(salsa).getByText('Ya no está en el horario · 2 personas')).toBeInTheDocument();
  });

  it('lists the members of a class sorted, each name a link to the member page', () => {
    renderList();

    const list = screen.getByRole('list', { name: 'Salsa 28 de octubre de 2026 · 23:30 a 00:30 · Sala 1' });
    const members = within(list).getAllByRole('link');
    expect(members.map((link) => link.textContent)).toEqual(['Ana Perez', 'Beto Ruiz']);
    expect(members[0]).toHaveAttribute('href', '/admin/members/m-1');
    expect(members[1]).toHaveAttribute('href', '/admin/members/m-2');
  });

  it('words a member without a name neutrally, still linked to the member page', () => {
    renderList([row({ fullName: null })]);

    expect(screen.getByRole('link', { name: 'Miembro sin nombre' })).toHaveAttribute('href', '/admin/members/m-1');
  });

  it('keeps the class when its stored date cannot be written', () => {
    renderList([row({ classDate: '2026-02-30' })]);

    expect(screen.getByText('Fecha no disponible · 23:30 a 00:30 · Sala 1')).toBeInTheDocument();
    expect(copyButton('Copiar nombres de Salsa, Fecha no disponible, 23:30')).toBeInTheDocument();
  });

  it('shows nothing of a member but the name, not even in a link', () => {
    const { container } = renderList([row({ email: 'ana@example.test', phone: '+51 999 888 777' })]);

    expect(container.innerHTML).not.toMatch(/ana@example\.test|999 888 777|mailto:|tel:/);
  });

  it('copies the names of a class, one per line, and says so', async () => {
    const writeText = vi.fn(async () => {});
    useClipboard({ writeText });
    renderList();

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

    await userEvent.click(copyButton('Copiar nombres de Bachata, martes, 27 de octubre, 18:00'));

    await waitFor(() => expect(within(classes()[0]).getByRole('status'))
      .toHaveTextContent('No pudimos copiar los nombres. Selecciónalos en la lista.'));
  });

  it('renders nothing when there is nothing that stopped matching', () => {
    const { container } = renderList([]);

    expect(container).toBeEmptyDOMElement();
  });
});
