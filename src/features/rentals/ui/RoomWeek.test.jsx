import { readFileSync } from 'node:fs';

import {
  act, render, screen, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { weekdayOf } from '../../../shared/limaCalendar';
import RoomWeek from './RoomWeek';

// jsdom cannot lay out the time grid, so the library is replaced by a recorder.
const library = vi.hoisted(() => ({ props: null }));
vi.mock('@event-calendar/react', () => ({
  EventCalendar: (props) => {
    library.props = props;
    return <div data-testid="library" />;
  },
  TimeGrid: 'time-grid-plugin',
  Interaction: 'interaction-plugin',
}));

// Wednesday 4 February 2099; the week is 2 to 8 February, Tuesday 3 has a class and a rental.
const TODAY = '2099-02-04';
const rows = (extraRooms = []) => ({
  rooms: [{ id: 'sala-1', name: 'Sala 1' }, ...extraRooms],
  genres: [{ id: 'salsa', name: 'Salsa' }],
  teachers: [],
  courses: [{
    id: 'c1', genre_id: 'salsa', teacher_id: null, room_id: 'sala-1', level: null, note: null, is_rented: false,
  }],
  courseCycles: [{
    id: 'cy1', course_id: 'c1', starts_on: '2000-01-01', ends_on: null,
  }],
  cycleSlots: [{
    id: 'sl1', cycle_id: 'cy1', weekday: weekdayOf('2099-02-03'), starts_at: '19:00:00', ends_at: '21:00:00',
  }],
  classCancellations: [],
});
const rentals = [{
  id: 'rent1', roomId: 'sala-1', renterName: 'Ana Ruiz', date: '2099-02-03', startsAt: '10:00', endsAt: '12:00',
}];
const recurring = [{
  id: 'rr1', roomId: 'sala-1', renterName: 'Beto Luna', weekdays: [weekdayOf('2099-02-05')], startsAt: '18:00', endsAt: '20:00', startsOn: '2099-01-01', endsOn: null,
}];

const at = (day, hour, minute = 0) => new Date(2099, 1, day, hour, minute);

function setup(props = {}) {
  const handlers = { onNewRental: vi.fn(), onRent: vi.fn(), onOpen: vi.fn() };
  render(
    <RoomWeek
      rows={rows()}
      rentals={rentals}
      recurringRentals={recurring}
      cancellations={[]}
      today={TODAY}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...handlers}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
    />,
  );
  act(() => library.props.datesSet({ start: at(2, 0), end: at(9, 0) }));
  return handlers;
}

describe('RoomWeek', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('names the page, the room and the week, with the action and the legend', async () => {
    const { onNewRental } = setup();
    expect(screen.getByRole('heading', { level: 2, name: 'Calendario' })).toBeInTheDocument();
    expect(screen.getByText('Sala 1 · Semana del 2 de febrero de 2099 al 8 de febrero de 2099')).toBeInTheDocument();
    const legend = within(screen.getByRole('list', { name: 'Leyenda' }));
    expect(legend.getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      ['Alquiler', 'Clase', 'Clase anulada', 'Se repite cada semana'],
    );
    await userEvent.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));
    expect(onNewRental).toHaveBeenCalled();
  });

  it('offers no room select with one room', () => {
    setup();
    expect(screen.queryByLabelText('Salón')).not.toBeInTheDocument();
  });

  it('shows the room select with two rooms and draws the chosen room', async () => {
    setup({ rows: rows([{ id: 'sala-2', name: 'Sala 2' }]) });
    await userEvent.selectOptions(screen.getByLabelText('Salón'), 'Sala 2');
    expect(library.props.events).toEqual([]);
    expect(screen.getByText(/^Sala 2 · Semana/)).toBeInTheDocument();
  });

  it('draws the classes and rentals of the week on their dates', () => {
    setup();
    expect(library.props.events.map((e) => e.title).sort()).toEqual([
      'Alquiler · Ana Ruiz',
      'Alquiler · Beto Luna · Se repite cada semana',
      'Salsa',
    ]);
  });

  it('opens the detail of a rental and of a repeating one, and nothing for a class', () => {
    const { onOpen } = setup();
    const idOf = (title) => library.props.events.find((e) => e.title === title).id;
    library.props.eventClick({ event: { id: idOf('Salsa') } });
    expect(onOpen).not.toHaveBeenCalled();
    library.props.eventClick({ event: { id: idOf('Alquiler · Ana Ruiz') } });
    expect(onOpen).toHaveBeenLastCalledWith({ kind: 'rental', id: 'rent1' });
    library.props.eventClick({ event: { id: idOf('Alquiler · Beto Luna · Se repite cada semana') } });
    expect(onOpen).toHaveBeenLastCalledWith({ kind: 'recurring', id: 'rr1' });
  });

  it('opens the new rental with the date and hours of free time that has not passed', () => {
    const { onRent } = setup();
    library.props.select({ start: at(6, 9), end: at(6, 11) });
    expect(onRent).toHaveBeenCalledWith({
      roomId: 'sala-1', date: '2099-02-06', startsAt: '09:00', endsAt: '11:00',
    });
  });

  it('keeps a click on free time inside the free stretch', () => {
    const { onRent } = setup();
    // Thursday: the repeating rental holds 18:00-20:00, so a click at 18:30 is occupied.
    library.props.dateClick({ date: at(5, 18, 30) });
    expect(onRent).not.toHaveBeenCalled();
    // A drag into it stops where it starts.
    library.props.select({ start: at(5, 15), end: at(5, 19) });
    expect(onRent).toHaveBeenCalledWith({
      roomId: 'sala-1', date: '2099-02-05', startsAt: '15:00', endsAt: '18:00',
    });
  });

  it('opens nothing for time that is occupied or already past', () => {
    const { onRent } = setup();
    library.props.select({ start: at(5, 19), end: at(5, 20) });
    library.props.select({ start: at(2, 9), end: at(2, 10) });
    // Today, 10:00 Lima: 08:00 has passed.
    library.props.select({ start: at(4, 8), end: at(4, 9) });
    expect(onRent).not.toHaveBeenCalled();
  });

  it('tells the kinds apart by more than colour in the stylesheet', () => {
    const css = readFileSync('src/features/rentals/ui/css/rentals-calendar.css', 'utf8');
    const rule = (kind) => css.match(new RegExp(`\\.rentals-week__event--${kind}[^{]*\\{[^}]*\\}`))?.[0] ?? '';
    expect(rule('cancelled')).toMatch(/dashed/);
    expect(rule('cancelled')).toMatch(/line-through/);
    expect(rule('class')).toMatch(/border: 1px solid/);
    expect(rule('rental')).toMatch(/background: var\(--accent-strong\)/);
  });

  it('stripes the events of a repeating rental like the legend swatch does', () => {
    const css = readFileSync('src/features/rentals/ui/css/rentals-calendar.css', 'utf8');
    const blocks = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)];
    const striped = (selector) => blocks.some(
      ([, selectors, body]) => selectors.includes(selector) && /repeating-linear-gradient/.test(body),
    );
    expect(striped('.rentals-week__swatch--recurring')).toBe(true);
    expect(striped('.rentals-week__event--recurring')).toBe(true);
  });

  it('gives the rental of the phone list a control of at least 4.4rem', () => {
    const css = readFileSync('src/features/rentals/ui/css/rentals-admin.css', 'utf8');
    expect(css.match(/\.room-agenda__open\s*\{[^}]*\}/)[0]).toMatch(/min-height: 4\.4rem/);
  });
});
