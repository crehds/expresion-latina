import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { weekdayOf } from '../../../shared/limaCalendar';
import RoomAgenda from './RoomAgenda';

// Far from today either way; Wednesday 4 February 2099, so the week is 2 to 8 February.
const TODAY = '2099-02-04';
const TUESDAY = '2099-02-03';
const NEXT_MONDAY = '2099-02-09';

const baseRows = (extra = {}) => ({
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'tango', name: 'Tango' }],
  teachers: [{ id: 't1', name: 'Marta Díaz' }],
  courses: [
    {
      id: 'c1', genre_id: 'salsa', teacher_id: 't1', room_id: 'sala-1', level: null, note: null, is_rented: false,
    },
    {
      id: 'c2', genre_id: 'tango', teacher_id: null, room_id: 'sala-1', level: null, note: null, is_rented: false,
    },
  ],
  courseCycles: [
    {
      id: 'cy1', course_id: 'c1', starts_on: '2000-01-01', ends_on: null,
    },
    {
      id: 'cy2', course_id: 'c2', starts_on: '2000-01-01', ends_on: null,
    },
  ],
  cycleSlots: [
    {
      id: 'sl1', cycle_id: 'cy1', weekday: weekdayOf(TUESDAY), starts_at: '19:00:00', ends_at: '21:00:00',
    },
    {
      id: 'sl2', cycle_id: 'cy2', weekday: weekdayOf(TUESDAY), starts_at: '14:00:00', ends_at: '16:00:00',
    },
  ],
  classCancellations: [],
  ...extra,
});
const rentals = [{
  id: 'rent1', roomId: 'sala-1', renterName: 'Ana Ruiz', date: TUESDAY, startsAt: '10:00', endsAt: '12:00',
}];

const renderAgenda = (rows = baseRows(), onRent = vi.fn()) => {
  render(<RoomAgenda rows={rows} rentals={rentals} today={TODAY} onRent={onRent} />);
  return onRent;
};
const dayOf = (name) => screen.getByRole('heading', { name }).closest('li');

describe('RoomAgenda', () => {
  it('shows the week from Monday to Sunday and moves it with the buttons', async () => {
    const user = userEvent.setup();
    renderAgenda();

    expect(screen.getByRole('heading', { level: 3, name: 'Agenda de la sala' })).toBeInTheDocument();
    const names = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
    expect(names).toHaveLength(7);
    expect(names[0]).toMatch(/^Lunes.*2 de febrero/);
    expect(names[6]).toMatch(/^Domingo.*8 de febrero/);

    await user.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    expect(screen.getAllByRole('heading', { level: 4 })[0]).toHaveTextContent(/^Lunes.*9 de febrero/);
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }));
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }));
    expect(screen.getAllByRole('heading', { level: 4 })[0]).toHaveTextContent(/^Lunes.*26 de enero/);
    await user.click(screen.getByRole('button', { name: 'Esta semana' }));
    expect(screen.getAllByRole('heading', { level: 4 })[0]).toHaveTextContent(/^Lunes.*2 de febrero/);
    expect(NEXT_MONDAY).toBe('2099-02-09');
  });

  it('lists classes, rentals and free gaps of a day in time order', () => {
    renderAgenda();

    const items = within(dayOf(/^Martes/)).getAllByRole('listitem').map((li) => li.textContent);
    expect(items[0]).toMatch(/08:00 - 10:00.*Libre/);
    expect(items[1]).toMatch(/10:00 - 12:00.*Ana Ruiz/);
    expect(items[2]).toMatch(/12:00 - 14:00.*Libre/);
    expect(items[3]).toMatch(/14:00 - 16:00.*Tango/);
    expect(items[4]).toMatch(/16:00 - 19:00.*Libre/);
    expect(items[5]).toMatch(/19:00 - 21:00.*Salsa.*Marta Díaz/);
    expect(items[6]).toMatch(/21:00 - 22:30.*Libre/);
    // A day with nothing is free all the opening hours.
    expect(within(dayOf(/^Lunes/)).getByText(/08:00 - 22:30/)).toBeInTheDocument();
  });

  it('shows a cancelled class as Anulada and counts its time as free', () => {
    renderAgenda(baseRows({
      classCancellations: [{
        id: 'x', course_id: 'c2', date: TUESDAY, starts_at: '14:00:00',
      }],
    }));

    const items = within(dayOf(/^Martes/)).getAllByRole('listitem').map((li) => li.textContent);
    expect(items.find((text) => text.includes('Tango'))).toMatch(/14:00 - 16:00.*Anulada/);
    expect(items.some((text) => /12:00 - 19:00.*Libre/.test(text))).toBe(true);
  });

  it('asks to rent a free gap with its date and hours', async () => {
    const user = userEvent.setup();
    const onRent = renderAgenda();

    const gap = within(dayOf(/^Martes/)).getAllByRole('button', { name: /^Alquilar/ })[1];
    await user.click(gap);
    expect(onRent).toHaveBeenCalledWith({
      roomId: 'sala-1', date: TUESDAY, startsAt: '12:00', endsAt: '14:00',
    });
    // Only free gaps offer it.
    expect(within(dayOf(/^Martes/)).getAllByRole('button', { name: /^Alquilar/ })).toHaveLength(4);
  });

  it('shows a room select only when there is more than one room', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <RoomAgenda rows={baseRows()} rentals={rentals} today={TODAY} onRent={vi.fn()} />,
    );
    expect(screen.queryByLabelText('Salón')).not.toBeInTheDocument();
    unmount();

    const rows = baseRows({
      rooms: [{ id: 'sala-1', name: 'Sala 1' }, { id: 'sala-2', name: 'Sala 2' }],
    });
    render(<RoomAgenda rows={rows} rentals={rentals} today={TODAY} onRent={vi.fn()} />);
    expect(within(dayOf(/^Martes/)).getByText(/Ana Ruiz/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Salón'), 'sala-2');
    expect(within(dayOf(/^Martes/)).queryByText(/Ana Ruiz/)).not.toBeInTheDocument();
    expect(within(dayOf(/^Martes/)).getByText(/08:00 - 22:30/)).toBeInTheDocument();
  });
});
