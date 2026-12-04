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

const renderAgenda = (rows = baseRows(), onRent = vi.fn(), today = TODAY) => {
  render(<RoomAgenda rows={rows} rentals={rentals} today={today} onRent={onRent} />);
  return onRent;
};
const chosenDay = () => screen.getByRole('heading', { level: 4 }).parentElement;
const dayButton = (name) => screen.getByRole('button', { name });
const pickDay = (user, name) => user.click(dayButton(name));

describe('RoomAgenda', () => {
  it('shows a strip of the seven days with their free time and the chosen day marked', async () => {
    const user = userEvent.setup();
    renderAgenda();

    expect(screen.getByRole('heading', { level: 3, name: 'Agenda de la sala' })).toBeInTheDocument();
    const strip = within(screen.getByRole('group', { name: 'Días de la semana' }));
    const days = strip.getAllByRole('button');
    expect(days).toHaveLength(7);
    expect(days[0]).toHaveTextContent('Lun 2');
    expect(days[6]).toHaveTextContent('Dom 8');
    // Monday is empty: the whole opening hours, 14 h 30 min.
    expect(days[0]).toHaveTextContent('14 h 30 min libres');
    // Tuesday: 2 h + 2 h + 3 h + 1 h 30 min free.
    expect(strip.getByRole('button', { name: /^Mar 3/ })).toHaveTextContent('8 h 30 min libres');
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    expect(strip.getAllByRole('button')[0]).toHaveTextContent('Lun 9');
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }));
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }));
    expect(strip.getAllByRole('button')[0]).toHaveTextContent('Lun 26');
    await user.click(screen.getByRole('button', { name: 'Esta semana' }));
    expect(strip.getAllByRole('button')[0]).toHaveTextContent('Lun 2');
    expect(NEXT_MONDAY).toBe('2099-02-09');
  });

  it('lists a single class of the academy on its day, and its time is not free', async () => {
    const user = userEvent.setup();
    const offer = {
      id: 'k1', name: 'Sueltísima', genre_id: 'salsa', teacher_id: 't1', day: '2099-02-05', starts_at: '16:00:00', ends_at: '17:00:00',
    };
    renderAgenda(baseRows({ singleClassOffers: [offer] }));

    // Thursday, after today: the whole opening hours, 14 h 30 min, less the hour of the class.
    expect(dayButton(/^Jue 5/)).toHaveTextContent('13 h 30 min libres');
    await pickDay(user, /^Jue 5/);
    const day = within(chosenDay());
    expect(day.getByText('Clase suelta · Sueltísima · Marta Díaz')).toBeInTheDocument();
    expect(day.getByRole('button', { name: /de 08:00 a 16:00$/ })).toBeInTheDocument();
    expect(day.getByRole('button', { name: /de 17:00 a 22:30$/ })).toBeInTheDocument();
  });

  it('says Sin horas libres and the short free time of a day', () => {
    const full = [
      {
        id: 'a', roomId: 'sala-1', renterName: 'Ana', date: '2099-02-02', startsAt: '08:00', endsAt: '22:30',
      },
      {
        id: 'b', roomId: 'sala-1', renterName: 'Ana', date: '2099-02-05', startsAt: '08:00', endsAt: '22:00',
      },
    ];
    render(<RoomAgenda rows={baseRows()} rentals={full} today={TODAY} onRent={vi.fn()} />);
    expect(dayButton(/^Lun 2/)).toHaveTextContent('Sin horas libres');
    expect(dayButton(/^Jue 5/)).toHaveTextContent('30 min libres');
  });

  it('starts on today, and choosing a day shows only that day', async () => {
    const user = userEvent.setup();
    renderAgenda();

    expect(dayButton(/^Mié 4/)).toHaveAttribute('aria-pressed', 'true');
    expect(dayButton(/^Mar 3/)).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent(/^Miércoles.*4 de febrero/);
    expect(screen.queryByText(/Ana Ruiz/)).not.toBeInTheDocument();

    await pickDay(user, /^Mar 3/);
    expect(dayButton(/^Mar 3/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent(/^Martes.*3 de febrero/);
    expect(within(chosenDay()).getByText(/Ana Ruiz/)).toBeInTheDocument();
  });

  it('keeps the same weekday when the week moves', async () => {
    const user = userEvent.setup();
    renderAgenda();

    await pickDay(user, /^Mar 3/);
    await user.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    expect(dayButton(/^Mar 10/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent(/^Martes.*10 de febrero/);
    await user.click(screen.getByRole('button', { name: 'Esta semana' }));
    expect(dayButton(/^Mar 3/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('lists classes, rentals and free gaps of a day in time order', async () => {
    const user = userEvent.setup();
    renderAgenda();
    await pickDay(user, /^Mar 3/);

    const items = within(chosenDay()).getAllByRole('listitem').map((li) => li.textContent);
    expect(items[0]).toMatch(/08:00 - 10:00.*Libre/);
    expect(items[1]).toMatch(/10:00 - 12:00.*Ana Ruiz/);
    expect(items[2]).toMatch(/12:00 - 14:00.*Libre/);
    expect(items[3]).toMatch(/14:00 - 16:00.*Tango/);
    expect(items[4]).toMatch(/16:00 - 19:00.*Libre/);
    expect(items[5]).toMatch(/19:00 - 21:00.*Salsa.*Marta Díaz/);
    expect(items[6]).toMatch(/21:00 - 22:30.*Libre/);
    // A day with nothing is free all the opening hours.
    await pickDay(user, /^Lun 2/);
    expect(within(chosenDay()).getByText(/08:00 - 22:30/)).toBeInTheDocument();
  });

  it('shows a cancelled class as Anulada and counts its time as free', async () => {
    const user = userEvent.setup();
    renderAgenda(baseRows({
      classCancellations: [{
        id: 'x', course_id: 'c2', date: TUESDAY, starts_at: '14:00:00',
      }],
    }));
    await pickDay(user, /^Mar 3/);

    const items = within(chosenDay()).getAllByRole('listitem').map((li) => li.textContent);
    expect(items.find((text) => text.includes('Tango'))).toMatch(/14:00 - 16:00.*Anulada/);
    expect(items.some((text) => /12:00 - 19:00.*Libre/.test(text))).toBe(true);
  });

  it('asks to rent a free gap with its date and hours', async () => {
    const user = userEvent.setup();
    // Today is that Tuesday: a day before today offers no gap to rent.
    const onRent = renderAgenda(baseRows(), vi.fn(), TUESDAY);
    await pickDay(user, /^Mar 3/);

    const gap = within(chosenDay()).getAllByRole('button', { name: /^Alquilar/ })[1];
    await user.click(gap);
    expect(onRent).toHaveBeenCalledWith({
      roomId: 'sala-1', date: TUESDAY, startsAt: '12:00', endsAt: '14:00',
    });
    // Only free gaps offer it.
    expect(within(chosenDay()).getAllByRole('button', { name: /^Alquilar/ })).toHaveLength(4);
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
    await pickDay(user, /^Mar 3/);
    expect(within(chosenDay()).getByText(/Ana Ruiz/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Salón'), 'sala-2');
    expect(within(chosenDay()).queryByText(/Ana Ruiz/)).not.toBeInTheDocument();
    expect(within(chosenDay()).getByText(/08:00 - 22:30/)).toBeInTheDocument();
  });

  it('makes a rental open its detail when asked to, and a class not', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(
      <RoomAgenda
        rows={baseRows()}
        rentals={rentals}
        today={TODAY}
        onRent={vi.fn()}
        onOpen={onOpen}
      />,
    );
    await pickDay(user, /^Mar 3/);

    await user.click(within(chosenDay()).getByRole('button', { name: 'Alquiler · Ana Ruiz' }));
    expect(onOpen).toHaveBeenCalledWith({ kind: 'rental', id: 'rent1' });
    expect(within(chosenDay()).queryByRole('button', { name: /Salsa/ })).not.toBeInTheDocument();
  });
});
