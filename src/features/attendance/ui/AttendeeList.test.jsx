import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import AttendeeList from './AttendeeList';

// A confirmation as the adapter's admin read returns it.
const row = (overrides = {}) => ({
  memberId: 'm-1',
  fullName: 'Ana Perez',
  classDate: '2026-10-26',
  startTime: '19:00',
  endTime: '20:00',
  genreId: 'salsa',
  roomKey: 'sala-1',
  genreName: 'Salsa',
  roomLabel: 'Sala 1',
  ...overrides,
});

// A class as the page hands it over: written from its first confirmation.
const lesson = (key, rows, { info = rows[0] ?? row(), teacherName = 'Omar López' } = {}) => ({
  key, info, teacherName, rows,
});

const LINE = '26 de octubre de 2026 · 19:00 a 20:00 · Sala 1';

function renderList(classes, {
  most = 3, query = '', selected = classes[0]?.key ?? null, withDate = false,
} = {}) {
  return render(
    <MemoryRouter>
      <AttendeeList
        classes={classes}
        most={most}
        query={query}
        selected={selected}
        classTo={(key) => `?class=${key}`}
        withDate={withDate}
      />
    </MemoryRouter>,
  );
}

const lines = () => within(screen.getByRole('list', { name: 'Clases' })).getAllByRole('link')
  .map((link) => link.textContent);
const names = () => within(screen.getByRole('list', { name: 'Salsa' })).getAllByRole('listitem')
  .map((item) => item.textContent);

describe('AttendeeList', () => {
  it('writes the chosen class from the snapshot stored with the confirmations', () => {
    renderList([lesson('a', [row()])]);

    const chosen = screen.getByRole('region', { name: 'Salsa' });
    expect(within(chosen).getByText(LINE)).toBeInTheDocument();
    expect(within(chosen).getByText('Omar López')).toBeInTheDocument();
  });

  it('writes one line per class, its date only when asked, and links it to its choice', () => {
    renderList([lesson('a', [row()]), lesson('b', [], { info: row({ startTime: '20:00', endTime: '21:00' }) })]);
    expect(lines()).toEqual(['19:00 a 20:00 Salsa Omar López 1 persona', '20:00 a 21:00 Salsa Omar López 0 personas']);
    expect(screen.getByRole('link', { name: /^20:00/ })).toHaveAttribute('href', '/?class=b');
  });

  it('writes the date on each line when asked', () => {
    renderList([lesson('a', [row()])], { withDate: true });
    expect(lines()).toEqual(['lunes, 26 de octubre 19:00 a 20:00 Salsa Omar López 1 persona']);
  });

  it('marks the chosen class, and shows only its names', () => {
    renderList([
      lesson('a', [row({ memberId: 'm-1' })]),
      lesson('b', [row({ memberId: 'm-2', fullName: 'Beto Ruiz', startTime: '20:00' })]),
    ], { selected: 'b' });

    expect(screen.getByRole('link', { current: true })).toHaveTextContent(/^20:00/);
    expect(names()).toEqual(['Beto Ruiz']);
    expect(screen.queryByText('Ana Perez')).not.toBeInTheDocument();
  });

  it('counts the people of each class, in the singular and the plural', () => {
    renderList([
      lesson('a', [row({ memberId: 'm-1' })]),
      lesson('b', [row({ memberId: 'm-2', startTime: '20:00' }), row({ memberId: 'm-3', startTime: '20:00' })]),
    ]);

    expect(lines().map((line) => line.split('López ')[1])).toEqual(['1 persona', '2 personas']);
    expect(screen.getByText('1 persona', { selector: '.attendee-list__count' })).toBeInTheDocument();
  });

  it('lists the names sorted, with nothing to open, whatever the order they came in', () => {
    renderList([lesson('a', [
      row({ memberId: 'm-1', fullName: 'Luis Soto' }),
      row({ memberId: 'm-2', fullName: 'Ana Perez' }),
      row({ memberId: 'm-3', fullName: 'Álvaro Gil' }),
      row({ memberId: 'm-4', fullName: 'Beto Ruiz' }),
    ])]);

    expect(names()).toEqual(['Álvaro Gil', 'Ana Perez', 'Beto Ruiz', 'Luis Soto']);
    expect(document.querySelector('details')).toBeNull();
  });

  it('words a member without a name neutrally and sorts it with the rest', () => {
    renderList([lesson('a', [
      row({ memberId: 'm-1', fullName: null }),
      row({ memberId: 'm-2', fullName: 'Ana Perez' }),
    ])]);

    expect(names()).toEqual(['Ana Perez', 'Miembro sin nombre']);
  });

  it('lists two people with the same name', () => {
    renderList([lesson('a', [
      row({ memberId: 'm-1', fullName: 'Ana Perez' }),
      row({ memberId: 'm-2', fullName: 'Ana Perez' }),
    ])]);

    expect(names()).toEqual(['Ana Perez', 'Ana Perez']);
  });

  it('keeps the class when its stored date cannot be written', () => {
    renderList([lesson('a', [row({ classDate: 'not-a-date' })])], { withDate: true });

    expect(screen.getByText('Fecha no disponible · 19:00 a 20:00 · Sala 1')).toBeInTheDocument();
    expect(lines()).toEqual(['Fecha no disponible 19:00 a 20:00 Salsa Omar López 1 persona']);
    expect(screen.queryByText(/not-a-date/)).not.toBeInTheDocument();
  });

  it('shows nothing of the member but the name', () => {
    renderList([lesson('a', [row({ memberId: 'secret-id', email: 'ana@example.test' })])]);

    expect(screen.queryByText(/secret-id|ana@example\.test/)).not.toBeInTheDocument();
    expect(screen.getByText('Ana Perez')).toBeInTheDocument();
  });

  it('leaves out the teacher of a class the schedule names none for', () => {
    renderList([lesson('a', [row()], { teacherName: null })]);

    expect(screen.queryByText('Omar López')).not.toBeInTheDocument();
    expect(lines()).toEqual(['19:00 a 20:00 Salsa 1 persona']);
  });

  it('measures the bar against the fullest class of the week it is given, even while searching', () => {
    renderList([
      lesson('a', [row({ memberId: 'm-1' }), row({ memberId: 'm-2' }), row({ memberId: 'm-3' })]),
      lesson('b', [row({ memberId: 'm-4', fullName: 'Beto Ruiz', startTime: '20:00' })]),
    ], { query: 'beto', most: 5, selected: 'b' });

    const bar = document.querySelector('meter');
    expect(bar).toHaveAttribute('value', '1');
    expect(bar).toHaveAttribute('max', '5');
    expect(bar).toHaveAttribute('aria-hidden', 'true');
  });

  it('names only the members who match a search, but every member of a class that matches', () => {
    const classes = [lesson('a', [
      row({ memberId: 'm-1', fullName: 'Luis Soto' }),
      row({ memberId: 'm-2', fullName: 'Ana Perez' }),
    ])];
    const { unmount } = renderList(classes, { query: 'PÉREZ' });
    expect(names()).toEqual(['Ana Perez']);
    expect(screen.getByText('2 personas', { selector: '.attendee-list__count' })).toBeInTheDocument();
    unmount();

    renderList(classes, { query: 'omar' });
    expect(names()).toEqual(['Ana Perez', 'Luis Soto']);
  });

  it('chooses the first class left when the search leaves out the chosen one', () => {
    renderList([
      lesson('a', [row({ memberId: 'm-1' })]),
      lesson('b', [row({ memberId: 'm-2', fullName: 'Beto Ruiz', startTime: '20:00' })]),
    ], { query: 'ana', selected: 'b' });

    expect(lines()).toHaveLength(1);
    expect(screen.getByRole('link', { current: true })).toHaveTextContent(/^19:00/);
    expect(names()).toEqual(['Ana Perez']);
  });

  it('says so when the search leaves no class', () => {
    renderList([lesson('a', [row()])], { query: 'zzz' });

    expect(screen.getByText('Ninguna clase ni miembro coincide con tu búsqueda.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('AttendeeList styles', () => {
  // jsdom applies no CSS: the list and the chosen class stack on a narrow screen (the
  // list first, as in the markup) and sit side by side on a wide one, and the names
  // flow into as many columns as fit, so a class of 20 stays short (S12).
  const css = readFileSync('src/features/attendance/ui/css/attendee-list.css', 'utf8');

  it('stacks the list and the chosen class on a narrow screen', () => {
    expect(css).toMatch(/\.attendee-list\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
  });

  it('sets them side by side from a wide screen', () => {
    expect(css).toMatch(
      /@media \(min-width: \d+px\)\s*\{\s*\.attendee-list\s*\{[^}]*grid-template-columns:\s*minmax\([^)]*\)\s+minmax\([^)]*\);/,
    );
  });

  it('flows the names into columns', () => {
    expect(css).toMatch(/\.attendee-list__names\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fill,/);
  });
});
