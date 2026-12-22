/**
 * What the admin's single-class screens decide without the screen (business-model-d5 S6, S7,
 * S12): the form's values and its errors, where a class stands in time, and the lines it says.
 */
import { isWithinOpeningHours, toMinutes } from '../../../rentals/domain/openingHours';
import { isIsoDate, limaInstant, todayInLima } from '../../../../shared/limaCalendar';

export const blankValues = () => ({
  name: '', genreId: '', teacherId: '', day: '', startsAt: '', endsAt: '', price: '', places: '',
});

const PRICE = /^\d+(?:[.,]\d{1,2})?$/;
const PLACES = /^\d+$/;
const TIME = /^\d{2}:\d{2}$/;

const priceOf = (text) => Number(text.trim().replace(',', '.'));

/**
 * `{ field: code }` for every wrong field, so the form says them all at once. `taken` (editing)
 * is the sign-ups that hold a place: the places cannot go below them.
 */
export function validateClass(values, { taken = 0 } = {}) {
  const errors = {};
  if (!values.name.trim()) errors.name = 'name';
  if (!values.genreId) errors.genreId = 'genre';
  if (!values.teacherId) errors.teacherId = 'teacher';
  if (!isIsoDate(values.day)) errors.day = 'day';
  if (!TIME.test(values.startsAt)) errors.startsAt = 'startsAt';
  if (!TIME.test(values.endsAt)) errors.endsAt = 'endsAt';
  else if (TIME.test(values.startsAt)) {
    if (toMinutes(values.startsAt) >= toMinutes(values.endsAt)) errors.endsAt = 'order';
    else if (!isWithinOpeningHours(values.startsAt, values.endsAt)) {
      errors[toMinutes(values.startsAt) < toMinutes('08:00') ? 'startsAt' : 'endsAt'] = 'hours';
    }
  }
  if (!PRICE.test(values.price.trim()) || priceOf(values.price) <= 0) errors.price = 'price';
  if (!PLACES.test(values.places.trim()) || Number(values.places) < 1) errors.places = 'places';
  else if (Number(values.places) < taken) errors.places = 'taken';
  return errors;
}

export const toFields = (values) => ({
  name: values.name.trim(),
  genreId: values.genreId,
  teacherId: values.teacherId,
  day: values.day,
  startsAt: values.startsAt,
  endsAt: values.endsAt,
  price: priceOf(values.price),
  places: Number(values.places),
});

/** The form of a saved class. */
export const valuesOf = (klass) => ({
  name: klass.name,
  genreId: klass.genreId,
  teacherId: klass.teacherId,
  day: klass.day,
  startsAt: klass.startsAt,
  endsAt: klass.endsAt,
  price: klass.price.toFixed(2),
  places: String(klass.places),
});

export const holidayOn = (day, holidays) => holidays.find((h) => h.day === day) ?? null;

const CLASHES = {
  course: (label) => `la clase de ${label}`,
  rental: () => 'un alquiler',
  single: (label) => `la clase suelta ${label}`,
};

export const clashLine = ({
  kind, label, startsAt, endsAt,
}) => `Choca con ${(CLASHES[kind] ?? CLASHES.single)(label)}, de ${startsAt} a ${endsAt}.`;

export const placesLeft = ({ places, taken }) => Math.max(places - taken, 0);

/** `{ phase: 'before' | 'during' | 'after', daysUntil }` in Lima time (days only before). */
export function momentOf({ day, startsAt, endsAt }, now) {
  if (now >= limaInstant(day, endsAt)) return { phase: 'after', daysUntil: 0 };
  if (now >= limaInstant(day, startsAt)) return { phase: 'during', daysUntil: 0 };
  const today = todayInLima(now);
  const daysUntil = Math.round((Date.parse(day) - Date.parse(today)) / 86400000);
  return { phase: 'before', daysUntil };
}

/** "+51 912 345 678" for a Peruvian number; an email (or anything else) as it is. */
export function formatContact(contact) {
  const match = /^\+51(\d{3})(\d{3})(\d{3})$/.exec(contact ?? '');
  return match ? `+51 ${match[1]} ${match[2]} ${match[3]}` : contact;
}

/**
 * The sign-ups by state. One with an `agreement` no longer goes to the class: it counts only as
 * `agreed`. `paid` and `unpaid` are the rest, by whether they paid.
 */
export function signupCounts(signups) {
  const count = (test) => signups.filter(test).length;
  const goes = (s) => s.status === 'confirmed' && !s.agreement;
  const pending = count((s) => s.status === 'pending');
  const confirmed = count(goes);
  const paid = count((s) => goes(s) && s.paid > 0);
  return {
    all: signups.length,
    pending,
    confirmed,
    agreed: count((s) => Boolean(s.agreement)),
    expired: count((s) => s.status === 'expired'),
    absent: count((s) => goes(s) && s.absent),
    paid,
    unpaid: pending + confirmed - paid,
  };
}
