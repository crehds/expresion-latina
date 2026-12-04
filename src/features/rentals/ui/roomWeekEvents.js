/**
 * The events of a room's week for the calendar component: its classes, the
 * classes cancelled for a date (their time stays free), the single rentals and
 * each occurrence of the repeating ones. Pure; built from the domain's
 * occupancy and occurrences, never a second rule.
 */
import { days } from '../../../data';
import { toLocalDate } from '../../catalog/domain/courseEvents';
import { sessionsOnDates } from '../../catalog/domain/academyRows';
import { occupancyOf } from '../domain/occupancy';
import { occurrencesOf } from '../domain/recurrence';
import * as copy from './rentalsAdminCopy';
import * as calendarCopy from './rentalsCalendarCopy';

/**
 * "Salsa · Básico · Marta Díaz", or "Clase suelta · Sueltísima · Marta Díaz" for a single class:
 * a class, as the agenda and the calendar name it.
 */
export function classTitle(rows, session) {
  const genre = rows.genres.find((g) => g.id === session.genreId)?.name ?? session.genreId;
  const teacher = rows.teachers.find((t) => t.id === session.teacherId)?.name;
  const name = session.single
    ? copy.singleClassNameOf(session.name)
    : copy.classNameOf(genre, session.level);
  return [name, teacher].filter(Boolean).join(' · ');
}

const eventOf = (date, item, fields) => ({
  id: `${fields.kind}-${item.id}`,
  start: toLocalDate(date, item.startsAt),
  end: toLocalDate(date, item.endsAt),
  classNames: [`rentals-week__event--${fields.kind}`],
  open: null,
  ...fields,
});

/**
 * `rows` the catalog rows (with the class cancellations), `room` the chosen
 * room, `rentals` the single rentals, `recurringRentals` and `cancellations`
 * the repeating ones and their cancelled dates, `dates` the ISO dates shown.
 * Events: `{ id, title, start, end, kind, classNames, open }`, `kind` one of
 * 'class' | 'cancelled' | 'rental' | 'recurring'; `open` is what choosing a
 * rental opens (`{ kind: 'rental' | 'recurring', id }`), null otherwise.
 */
export function roomWeekEvents({
  rows, room, rentals, recurringRentals, cancellations, dates,
}) {
  const standing = sessionsOnDates(rows, { dates, days });
  const everything = sessionsOnDates({ ...rows, classCancellations: [] }, { dates, days });
  const standingIds = new Set(standing.sessions.map((session) => session.id));
  const rented = [...rentals, ...occurrencesOf(recurringRentals, cancellations, dates)];

  return dates.flatMap((date) => {
    const occupied = occupancyOf({
      date,
      room,
      sessions: standing.sessions,
      timeSlots: standing.timeSlots,
      rentals: rented,
      singleClasses: rows.singleClassOffers ?? [],
    }).map((item) => {
      if (item.kind === 'class') {
        return eventOf(date, item, { kind: 'class', title: classTitle(rows, item.source) });
      }
      const name = copy.agendaRental(item.source.renterName ?? '');
      if (item.source.recurringId) {
        return eventOf(date, item, {
          kind: 'recurring',
          title: `${name} · ${calendarCopy.LEGEND_REPEATS}`,
          open: { kind: 'recurring', id: item.source.recurringId },
        });
      }
      return eventOf(date, item, { kind: 'rental', title: name, open: { kind: 'rental', id: item.id } });
    });
    const cancelled = occupancyOf({
      date, room, sessions: everything.sessions, timeSlots: everything.timeSlots, rentals: [],
    }).filter((item) => !standingIds.has(item.id)).map((item) => eventOf(date, item, {
      kind: 'cancelled', title: `${classTitle(rows, item.source)} · ${copy.AGENDA_CANCELLED}`,
    }));
    return [...occupied, ...cancelled];
  });
}
