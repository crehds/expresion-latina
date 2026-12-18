/**
 * The room's week on the shared calendar component (odd/tasks/admin-shell-rentals-ux S6),
 * for the wide layout of Calendario: the title, the room and the week, the
 * action, a legend, and the week itself. Choosing a rental opens its detail,
 * choosing free time that has not passed opens the new rental with that time;
 * a class, occupied time and past time open nothing.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { AdminPage, Button, Field } from '../../../components';
// Not in the components barrel: it would carry the calendar library to the public pages.
import WeekCalendar from '../../../components/WeekCalendar/WeekCalendar';
import { addDays, limaInstant, weekdayOf } from '../../../shared/limaCalendar';
import { fromLocalDate } from '../../catalog/domain/courseEvents';
import { freeGaps } from '../domain/occupancy';
import * as copy from './rentalsAdminCopy';
import * as calendarCopy from './rentalsCalendarCopy';
import { roomWeekEvents } from './roomWeekEvents';

import './css/rentals-calendar.css';

const LEGEND = [
  ['rental', calendarCopy.LEGEND_RENTAL],
  ['class', calendarCopy.LEGEND_CLASS],
  ['cancelled', calendarCopy.LEGEND_CANCELLED],
  ['recurring', calendarCopy.LEGEND_REPEATS],
];

export default function RoomWeek({
  rows, rentals, recurringRentals = [], cancellations = [], today, onNewRental, onRent, onOpen,
}) {
  const [roomId, setRoomId] = useState(rows.rooms[0]?.id);
  const [range, setRange] = useState(null);
  const room = rows.rooms.find((candidate) => candidate.id === roomId) ?? rows.rooms[0];
  if (!room) return null;

  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const first = range ? fromLocalDate(range.start).date : monday;
  const dates = Array.from({ length: 7 }, (_, offset) => addDays(first, offset));
  const events = roomWeekEvents({
    rows, room, rentals, recurringRentals, cancellations, dates,
  });

  // Free time is what the shown rentals and classes leave inside the opening hours.
  const rentFreeTime = ({ start, end }) => {
    const from = fromLocalDate(start);
    const to = fromLocalDate(end);
    const busy = events
      .filter((event) => event.kind !== 'cancelled' && fromLocalDate(event.start).date === from.date)
      .map((event) => ({
        startsAt: fromLocalDate(event.start).time, endsAt: fromLocalDate(event.end).time,
      }))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const gap = freeGaps(busy).find((g) => from.time >= g.startsAt && from.time < g.endsAt);
    if (!gap || limaInstant(from.date, from.time) < new Date()) return;
    const sameDay = to.date === from.date && to.time > from.time && to.time < gap.endsAt;
    onRent({
      roomId: room.id, date: from.date, startsAt: from.time, endsAt: sameDay ? to.time : gap.endsAt,
    });
  };

  return (
    <AdminPage
      title={copy.CALENDAR_TITLE}
      description={calendarCopy.roomAndWeek(room.name, dates[0], dates[6])}
      actions={<Button variant="primary" data-creates onClick={onNewRental}>{copy.NEW_RENTAL}</Button>}
    >
      <div className="rentals-week__bar">
        {rows.rooms.length > 1 && (
          <Field label={copy.ROOM_LABEL}>
            {({ id, describedBy }) => (
              <select className="field__control" id={id} aria-describedby={describedBy} value={room.id} onChange={(event) => setRoomId(event.target.value)}>
                {rows.rooms.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>{candidate.name}</option>
                ))}
              </select>
            )}
          </Field>
        )}
        <ul className="rentals-week__legend text-sm" aria-label={calendarCopy.LEGEND_LABEL}>
          {LEGEND.map(([kind, label]) => (
            <li key={kind} className="rentals-week__legend-item">
              <span className={`rentals-week__swatch rentals-week__swatch--${kind}`} aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
        <p className="text-sm rentals-week__hint">{calendarCopy.HINT}</p>
      </div>
      <WeekCalendar
        events={events}
        backgroundEvents={[]}
        onSelectSlot={rentFreeTime}
        onSelectEvent={(id) => {
          const open = events.find((event) => event.id === id)?.open;
          if (open) onOpen(open);
        }}
        onRangeChange={setRange}
      />
    </AdminPage>
  );
}

RoomWeek.propTypes = {
  rows: PropTypes.shape({
    rooms: PropTypes.arrayOf(PropTypes.shape({
      id: PropTypes.string, name: PropTypes.string,
    })).isRequired,
  }).isRequired,
  rentals: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  recurringRentals: PropTypes.arrayOf(PropTypes.shape({})),
  cancellations: PropTypes.arrayOf(PropTypes.shape({})),
  today: PropTypes.string.isRequired,
  onNewRental: PropTypes.func.isRequired,
  onRent: PropTypes.func.isRequired,
  onOpen: PropTypes.func.isRequired,
};
