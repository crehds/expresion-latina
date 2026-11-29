import PropTypes from 'prop-types';
// eslint-disable-next-line import/no-unresolved -- the package has only an `exports` map
import { EventCalendar, Interaction, TimeGrid } from '@event-calendar/react';
import '@event-calendar/react/index.css';

import './css/week-calendar.css';

// The only module that knows the calendar library: the rest of the app speaks
// this component's props, so the library can change without touching a screen.
const plugins = [TimeGrid, Interaction];
const HOUR_MS = 60 * 60 * 1000;

const buttonText = (text) => ({
  ...text, today: 'Hoy', prev: 'Semana anterior', next: 'Semana siguiente',
});

const eventShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  start: PropTypes.instanceOf(Date).isRequired,
  end: PropTypes.instanceOf(Date).isRequired,
});

/**
 * A Monday-first week of time slots. Click or drag on empty time to pick a slot,
 * click an event to open it; `backgroundEvents` (holidays) shade whole days.
 * `onRangeChange` fires on first render and whenever the visible week changes.
 */
export default function WeekCalendar({
  events,
  backgroundEvents,
  onSelectSlot,
  onSelectEvent,
  onRangeChange,
  minTime = '08:00',
  maxTime = '22:30',
  scrollTime = '17:00',
  initialDate = undefined,
}) {
  const shaded = backgroundEvents.map((event) => ({ ...event, display: 'background', allDay: true }));
  const dateOption = initialDate ? { date: initialDate } : {};

  return (
    <div className="week-calendar">
      <EventCalendar
        plugins={plugins}
        view="timeGridWeek"
        firstDay={1}
        slotMinTime={minTime}
        slotMaxTime={maxTime}
        slotDuration="00:30"
        // The grid scrolls inside a fixed height and opens on the evening, where
        // most classes are, instead of pushing them below the fold.
        height="min(72dvh, 80rem)"
        scrollTime={scrollTime}
        allDaySlot={false}
        locale="es"
        buttonText={buttonText}
        headerToolbar={{ start: 'title', center: '', end: 'today prev,next' }}
        selectable
        events={[...events, ...shaded]}
        select={({ start, end }) => onSelectSlot({ start, end })}
        dateClick={({ date }) => onSelectSlot({
          start: date, end: new Date(date.getTime() + HOUR_MS),
        })}
        eventClick={({ event }) => { if (event.display !== 'background') onSelectEvent(event.id); }}
        datesSet={({ start, end }) => onRangeChange({ start, end })}
        // eslint-disable-next-line react/jsx-props-no-spreading -- one optional library option
        {...dateOption}
      />
    </div>
  );
}

WeekCalendar.propTypes = {
  events: PropTypes.arrayOf(eventShape).isRequired,
  backgroundEvents: PropTypes.arrayOf(eventShape).isRequired,
  onSelectSlot: PropTypes.func.isRequired,
  onSelectEvent: PropTypes.func.isRequired,
  onRangeChange: PropTypes.func.isRequired,
  minTime: PropTypes.string,
  maxTime: PropTypes.string,
  scrollTime: PropTypes.string,
  initialDate: PropTypes.instanceOf(Date),
};
