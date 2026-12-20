/**
 * What occupies one room on one date (S6): the class sessions of that date
 * (cancelled ones are already gone, see rowsToAcademy) and the rentals.
 * Pure; times are 'HH:MM'.
 */
import { OPENING, fromMinutes, toMinutes } from './openingHours';

const minute = (time) => time.slice(0, 5);

// shortcut: single_class_offers has no room and admin_save_single_class sets none, so every single
// class takes the default room; add room_id to the view once the admin can choose one. The view
// also leaves out ended classes, so a past week shows none.
export const SINGLE_CLASS_ROOM = 'sala-1';

/**
 * Sorted items `{kind: 'class' | 'rental', id, startsAt, endsAt, source}` of a
 * room on a date. A single class is a 'class' whose source has `single: true`.
 *
 * @param {{date: string, room: {id: string, name: string}, sessions: object[],
 *   timeSlots: object[], rentals: object[], singleClasses?: object[]}} input `sessions` and
 *   `timeSlots` as rowsToAcademy returns them; `rentals` as `{id, roomId, date, startsAt, endsAt}`;
 *   `singleClasses` as the catalog's single_class_offers rows
 */
export function occupancyOf({
  date, room, sessions, timeSlots, rentals, singleClasses = [],
}) {
  const slots = new Map(timeSlots.map((slot) => [slot.id, slot]));
  const classes = sessions
    .filter((session) => session.date === date && session.room === room.name && !session.movedTo)
    .map((session) => ({
      kind: 'class',
      id: session.id,
      startsAt: slots.get(session.slotId).start,
      endsAt: slots.get(session.slotId).end,
      source: session,
    }));
  const rented = rentals
    .filter((rental) => rental.date === date && rental.roomId === room.id && !rental.cancelledAt)
    .map((rental) => ({
      kind: 'rental',
      id: rental.id,
      startsAt: minute(rental.startsAt),
      endsAt: minute(rental.endsAt),
      source: rental,
    }));
  const single = singleClasses
    .filter((offer) => offer.day === date && room.id === SINGLE_CLASS_ROOM)
    .map((offer) => ({
      kind: 'class',
      id: `single-${offer.id}`,
      startsAt: minute(offer.starts_at),
      endsAt: minute(offer.ends_at),
      source: {
        single: true, name: offer.name, genreId: offer.genre_id, teacherId: offer.teacher_id,
      },
    }));
  return [...classes, ...single, ...rented].sort(
    (a, b) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt),
  );
}

/** The first item overlapping the candidate; touching ends do not clash (L8). */
export function firstClash(candidate, occupancy, { ignoreId = null } = {}) {
  const start = toMinutes(candidate.startsAt);
  const end = toMinutes(candidate.endsAt);
  return occupancy.find((item) => item.id !== ignoreId
    && start < toMinutes(item.endsAt) && toMinutes(item.startsAt) < end) ?? null;
}

/** The free spans of an occupancy within the opening hours, in order. */
export function freeGaps(occupancy) {
  const gaps = [];
  let cursor = toMinutes(OPENING.startsAt);
  const close = toMinutes(OPENING.endsAt);
  occupancy.forEach((item) => {
    const gapEnd = Math.min(toMinutes(item.startsAt), close);
    if (gapEnd > cursor) gaps.push({ startsAt: fromMinutes(cursor), endsAt: fromMinutes(gapEnd) });
    cursor = Math.max(cursor, toMinutes(item.endsAt));
  });
  if (cursor < close) gaps.push({ startsAt: fromMinutes(cursor), endsAt: fromMinutes(close) });
  return gaps;
}
