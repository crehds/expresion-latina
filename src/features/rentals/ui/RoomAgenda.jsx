/**
 * The room agenda (S2, S6, S7): one week, Monday to Sunday, of what occupies
 * the room each day (classes, rentals) and where it is free within the opening
 * hours. A cancelled class stays listed as "Anulada" while its time counts as
 * free; a cancelled rental or a cancelled date of a repeating rental is not
 * listed, so its hours are free too. Built from the occupancy and the
 * occurrences of the domain, never a second rule.
 *
 * `rows` are the catalog rows (with the class cancellations), `rentals` the
 * one-off rentals, `recurringRentals` and `cancellations` the repeating ones
 * and their cancelled dates, `today` the Lima date; `onRent({roomId, date,
 * startsAt, endsAt})` asks to rent a free gap, which a day before today has none;
 * `onOpen({kind, id})`, when given, makes a rental open its detail.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Card, Field } from '../../../components';
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import { addDays, weekdayOf } from '../../../shared/limaCalendar';
import { sessionsOnDates } from '../../catalog/domain/academyRows';
import { freeGaps, occupancyOf } from '../domain/occupancy';
import { toMinutes } from '../domain/openingHours';
import { occurrencesOf } from '../domain/recurrence';
import * as copy from './rentalsAdminCopy';
import { classTitle } from './roomWeekEvents';

import './css/rentals-admin.css';

export default function RoomAgenda({
  rows, rentals, recurringRentals = [], cancellations = [], today, onRent, onOpen = undefined,
}) {
  const [weeks, setWeeks] = useState(0);
  // The chosen weekday, 0 = Monday; it starts on today and stays when the week moves.
  const [dayIndex, setDayIndex] = useState(() => (weekdayOf(today) + 6) % 7);
  const [roomId, setRoomId] = useState(rows.rooms[0]?.id);
  const room = rows.rooms.find((candidate) => candidate.id === roomId) ?? rows.rooms[0];
  if (!room) return null;

  const monday = addDays(today, -((weekdayOf(today) + 6) % 7) + weeks * 7);
  const dates = Array.from({ length: 7 }, (_, offset) => addDays(monday, offset));
  const standing = sessionsOnDates(rows, { dates, days });
  // The same week with no cancellations, only to list the cancelled classes.
  const everything = sessionsOnDates({ ...rows, classCancellations: [] }, { dates, days });
  const standingIds = new Set(standing.sessions.map((session) => session.id));
  const shortName = (date) => days.find((day) => day.weekday === weekdayOf(date)).shortName;
  const dayName = (date) => days.find((day) => day.weekday === weekdayOf(date)).name;

  const rented = [...rentals, ...occurrencesOf(recurringRentals, cancellations, dates)];
  const taken = (date) => occupancyOf({
    date,
    room,
    sessions: standing.sessions,
    timeSlots: standing.timeSlots,
    rentals: rented,
    singleClasses: rows.singleClassOffers ?? [],
  });
  const entriesOf = (date) => {
    const occupancy = taken(date);
    const cancelled = occupancyOf({
      date, room, sessions: everything.sessions, timeSlots: everything.timeSlots, rentals: [],
    }).filter((item) => !standingIds.has(item.id)).map((item) => ({ ...item, kind: 'cancelled' }));
    const gaps = freeGaps(occupancy).map((gap) => ({ ...gap, kind: 'gap', id: `gap-${gap.startsAt}` }));
    return [...occupancy, ...cancelled, ...gaps].sort(
      (a, b) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt),
    );
  };

  const freeMinutes = (date) => freeGaps(taken(date))
    .reduce((sum, gap) => sum + toMinutes(gap.endsAt) - toMinutes(gap.startsAt), 0);
  const chosen = dates[dayIndex];

  const label = (date, item) => {
    if (item.kind === 'rental') return copy.agendaRental(item.source.renterName ?? '');
    if (item.kind === 'gap') return copy.AGENDA_FREE;
    return classTitle(rows, item.source);
  };

  return (
    <Card title={copy.AGENDA_TITLE}>
      <div className="room-agenda__bar">
        <Button size="sm" onClick={() => setWeeks(weeks - 1)}>{copy.PREVIOUS_WEEK}</Button>
        <Button size="sm" onClick={() => setWeeks(0)}>{copy.THIS_WEEK}</Button>
        <Button size="sm" onClick={() => setWeeks(weeks + 1)}>{copy.NEXT_WEEK}</Button>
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
      </div>
      <div className="room-agenda__strip" role="group" aria-label={copy.AGENDA_DAYS}>
        {dates.map((date, index) => (
          <button
            key={date}
            type="button"
            className="room-agenda__tab text-sm"
            aria-pressed={index === dayIndex}
            onClick={() => setDayIndex(index)}
          >
            <span>{`${shortName(date)} ${Number(date.slice(8))}`}</span>
            <span>{copy.freeTime(freeMinutes(date))}</span>
          </button>
        ))}
      </div>
      <div>
        <h4 className="text-md rentals-section__title">{`${dayName(chosen)}, ${formatDateOnly(chosen)}`}</h4>
        <ul className="room-agenda__items">
          {entriesOf(chosen).map((item) => (
            <li key={`${item.kind}-${item.id}`} className={`text-sm room-agenda__item room-agenda__item--${item.kind}`}>
              <span>{copy.timeRange(item.startsAt, item.endsAt)}</span>
              {item.kind === 'rental' && onOpen ? (
                <button
                  type="button"
                  className="room-agenda__open"
                  onClick={() => onOpen(item.source.recurringId
                    ? { kind: 'recurring', id: item.source.recurringId }
                    : { kind: 'rental', id: item.id })}
                >
                  {label(chosen, item)}
                </button>
              ) : (
                <span>
                  {label(chosen, item)}
                  {item.kind === 'cancelled' && ` · ${copy.AGENDA_CANCELLED}`}
                </span>
              )}
              {item.kind === 'gap' && chosen >= today && (
                <Button
                  size="sm"
                  aria-label={copy.rentGapLabel(dayName(chosen), item.startsAt, item.endsAt)}
                  onClick={() => onRent({
                    roomId: room.id, date: chosen, startsAt: item.startsAt, endsAt: item.endsAt,
                  })}
                >
                  {copy.RENT_GAP}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

RoomAgenda.propTypes = {
  rows: PropTypes.shape({
    rooms: PropTypes.arrayOf(PropTypes.shape({
      id: PropTypes.string, name: PropTypes.string,
    })).isRequired,
    genres: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    teachers: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    singleClassOffers: PropTypes.arrayOf(PropTypes.shape({})),
  }).isRequired,
  rentals: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  recurringRentals: PropTypes.arrayOf(PropTypes.shape({})),
  cancellations: PropTypes.arrayOf(PropTypes.shape({})),
  today: PropTypes.string.isRequired,
  onRent: PropTypes.func.isRequired,
  onOpen: PropTypes.func,
};
