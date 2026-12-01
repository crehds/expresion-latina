/**
 * Default rent (A3, A4): hours x hourly price, in integer cents. Rates are time
 * ranges `{startsAt, endsAt, hourlyPrice}` (S1); a part of the block inside a
 * range is priced at that range, and a part with no rate makes the rent unknown.
 */
import { toMinutes } from './openingHours';

export const toCents = (amount) => Math.round(Number(amount) * 100);

/** Cents of one block, or null when a part of it has no rate. */
export function defaultRentCents(block, rates) {
  const start = toMinutes(block.startsAt);
  const end = toMinutes(block.endsAt);
  let covered = 0;
  let centMinutes = 0;
  rates.forEach((rate) => {
    const overlap = Math.min(end, toMinutes(rate.endsAt))
      - Math.max(start, toMinutes(rate.startsAt));
    if (overlap > 0) {
      covered += overlap;
      centMinutes += overlap * toCents(rate.hourlyPrice);
    }
  });
  return covered === end - start ? Math.round(centMinutes / 60) : null;
}

/** The summed default rent of classes `{startsAt, endsAt}`, null when any has no rate. */
export function classesRentCents(classes, rates) {
  const parts = classes.map((item) => defaultRentCents(item, rates));
  return parts.includes(null) ? null : parts.reduce((sum, cents) => sum + cents, 0);
}

/** A rented course's month rent: its monthly rent when set, else its classes' default rent. */
export function monthRentCents({ monthlyRent, classes }, rates) {
  return monthlyRent === null || monthlyRent === undefined
    ? classesRentCents(classes, rates)
    : toCents(monthlyRent);
}
