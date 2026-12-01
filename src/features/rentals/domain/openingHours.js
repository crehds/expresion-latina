/**
 * Opening hours of the academy (odd/tasks/business-model-d2-rentals S2):
 * the room is rented from 08:00 to 22:30. Times are 'HH:MM' (a database
 * 'HH:MM:SS' is read too), compared in whole minutes.
 */
export const OPENING = { startsAt: '08:00', endsAt: '22:30' };

/** Minutes since midnight of an 'HH:MM' or 'HH:MM:SS' time. */
export function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Back to 'HH:MM'. */
export function fromMinutes(total) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** Whether a block starts before it ends and lies inside the opening hours. */
export function isWithinOpeningHours(startsAt, endsAt) {
  const start = toMinutes(startsAt);
  const end = toMinutes(endsAt);
  return start < end && start >= toMinutes(OPENING.startsAt) && end <= toMinutes(OPENING.endsAt);
}
