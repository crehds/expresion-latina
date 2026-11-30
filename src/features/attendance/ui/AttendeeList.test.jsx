import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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

function renderList(classes, { groupBy = 'day', query = '' } = {}) {
  return render(<AttendeeList classes={classes} groupBy={groupBy} query={query} />);
}

const openClass = async (line = LINE) => {
  await userEvent.click(screen.getByText(/^lunes, 26 de octubre/));
  await userEvent.click(screen.getByText(line));
};

const names = () => within(screen.getByRole('list', { name: 'Salsa' })).getAllByRole('listitem')
  .map((item) => item.textContent);

describe('AttendeeList', () => {
  it('writes each class from the snapshot stored with the confirmations', () => {
    renderList([lesson('a', [row()])]);

    expect(screen.getByText('Salsa', { selector: '.attendee-list__genre' })).toBeInTheDocument();
    expect(screen.getByText(LINE)).toBeInTheDocument();
    expect(screen.getByText('Omar López')).toBeInTheDocument();
  });

  it('counts the people of each class, in the singular and the plural', () => {
    renderList([
      lesson('a', [row({ memberId: 'm-1' })]),
      lesson('b', [row({ memberId: 'm-2', startTime: '20:00' }), row({ memberId: 'm-3', startTime: '20:00' })]),
    ]);

    expect(screen.getByText('1 persona', { selector: '.attendee-list__count' })).toBeInTheDocument();
    expect(screen.getByText('2 personas', { selector: '.attendee-list__count' })).toBeInTheDocument();
    expect(screen.getByText('lunes, 26 de octubre · 2 clases · 3 personas')).toBeInTheDocument();
  });

  it('lists the names of an opened class sorted, whatever the order they came in', async () => {
    renderList([lesson('a', [
      row({ memberId: 'm-1', fullName: 'Luis Soto' }),
      row({ memberId: 'm-2', fullName: 'Ana Perez' }),
      row({ memberId: 'm-3', fullName: 'Álvaro Gil' }),
      row({ memberId: 'm-4', fullName: 'Beto Ruiz' }),
    ])]);
    expect(screen.getByText('Ana Perez')).not.toBeVisible();

    await openClass();

    expect(names()).toEqual(['Álvaro Gil', 'Ana Perez', 'Beto Ruiz', 'Luis Soto']);
    expect(screen.getByText('Ana Perez')).toBeVisible();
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

    expect(screen.getAllByText('Ana Perez')).toHaveLength(2);
    expect(screen.getByText('2 personas', { selector: '.attendee-list__count' })).toBeInTheDocument();
  });

  it('keeps the class when its stored date cannot be written', () => {
    renderList([lesson('a', [row({ classDate: 'not-a-date' })])]);

    expect(screen.getByText('Fecha no disponible · 19:00 a 20:00 · Sala 1')).toBeInTheDocument();
    expect(screen.getByText('Fecha no disponible · 1 clase · 1 persona')).toBeInTheDocument();
    expect(screen.queryByText(/not-a-date/)).not.toBeInTheDocument();
  });

  it('shows nothing of the member but the name', () => {
    renderList([lesson('a', [row({ memberId: 'secret-id', email: 'ana@example.test' })])]);

    expect(screen.queryByText(/secret-id|ana@example\.test/)).not.toBeInTheDocument();
    expect(screen.getByText('Ana Perez')).toBeInTheDocument();
  });

  it('leaves out the teacher of a class the schedule names none for', () => {
    renderList([lesson('a', [row()], { teacherName: null })], { groupBy: 'teacher' });

    expect(screen.getByText('Sin profesor asignado · 1 clase · 1 persona')).toBeInTheDocument();
    expect(screen.queryByText('Omar López')).not.toBeInTheDocument();
  });

  it('measures every bar against the fullest class of the week, even while searching', () => {
    renderList([
      lesson('a', [row({ memberId: 'm-1' }), row({ memberId: 'm-2' }), row({ memberId: 'm-3' })]),
      lesson('b', [row({ memberId: 'm-4', fullName: 'Beto Ruiz', startTime: '20:00' })]),
    ], { query: 'beto' });

    const bar = document.querySelector('meter');
    expect(bar).toHaveAttribute('value', '1');
    expect(bar).toHaveAttribute('max', '3');
  });
});
