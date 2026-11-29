import { render } from '@testing-library/react';

import WeekCalendar from './WeekCalendar';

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

const noop = () => {};
const defaults = {
  events: [], backgroundEvents: [], onSelectSlot: noop, onSelectEvent: noop, onRangeChange: noop,
};
const at = (hour) => new Date(2026, 11, 21, hour);

function setup(props = {}) {
  // The props are an object, so the test can override any one of them.
  // eslint-disable-next-line react/jsx-props-no-spreading
  render(<WeekCalendar {...defaults} {...props} />);
  return library.props;
}

describe('WeekCalendar options', () => {
  it('shows a Monday-first Spanish week from 08:00 to 22:30, without an all-day row', () => {
    const options = setup();
    expect(options.plugins).toEqual(['time-grid-plugin', 'interaction-plugin']);
    expect(options).toMatchObject({
      view: 'timeGridWeek',
      firstDay: 1,
      slotMinTime: '08:00',
      slotMaxTime: '22:30',
      allDaySlot: false,
      locale: 'es',
      selectable: true,
    });
    expect(options.buttonText({ today: 'today', prev: 'Previous week' })).toMatchObject({
      today: 'Hoy', prev: 'Semana anterior', next: 'Semana siguiente',
    });
  });

  it('scrolls inside a fixed height and opens on the evening, where most classes are', () => {
    const options = setup();
    expect(options).toMatchObject({ scrollTime: '17:00', height: 'min(72dvh, 80rem)' });
    expect(setup({ scrollTime: '09:00' })).toMatchObject({ scrollTime: '09:00' });
  });

  it('takes the time window and the first date from its props', () => {
    const options = setup({ minTime: '09:00', maxTime: '21:00', initialDate: at(0) });
    expect(options).toMatchObject({ slotMinTime: '09:00', slotMaxTime: '21:00', date: at(0) });
  });

  it('leaves the date to the library without an initial date', () => {
    expect(setup()).not.toHaveProperty('date');
  });

  it('passes events as they are and holidays as all-day background events', () => {
    const event = {
      id: 'a', title: 'Salsa', start: at(19), end: at(20),
    };
    const holiday = {
      id: 'h', title: 'Navidad', start: at(0), end: at(24),
    };
    const options = setup({ events: [event], backgroundEvents: [holiday] });
    expect(options.events).toEqual([
      event,
      { ...holiday, display: 'background', allDay: true },
    ]);
  });
});

describe('WeekCalendar callbacks', () => {
  it('turns a drag into onSelectSlot with start and end', () => {
    const onSelectSlot = vi.fn();
    setup({ onSelectSlot }).select({ start: at(19), end: at(21), allDay: false });
    expect(onSelectSlot).toHaveBeenCalledWith({ start: at(19), end: at(21) });
  });

  it('turns a click on empty time into a one-hour slot', () => {
    const onSelectSlot = vi.fn();
    setup({ onSelectSlot }).dateClick({ date: at(19), allDay: false });
    expect(onSelectSlot).toHaveBeenCalledWith({ start: at(19), end: at(20) });
  });

  it('reports the id of a clicked event', () => {
    const onSelectEvent = vi.fn();
    setup({ onSelectEvent }).eventClick({ event: { id: 'a' } });
    expect(onSelectEvent).toHaveBeenCalledWith('a');
  });

  it('ignores a click on a holiday background', () => {
    const onSelectEvent = vi.fn();
    setup({ onSelectEvent }).eventClick({ event: { id: 'h', display: 'background' } });
    expect(onSelectEvent).not.toHaveBeenCalled();
  });

  it('reports the visible range when it is set or changes', () => {
    const onRangeChange = vi.fn();
    setup({ onRangeChange }).datesSet({ start: at(0), end: at(24), view: {} });
    expect(onRangeChange).toHaveBeenCalledWith({ start: at(0), end: at(24) });
  });
});
