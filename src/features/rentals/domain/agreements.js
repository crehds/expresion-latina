/**
 * What was agreed with a renter (odd/tasks/single-class-rental-changes S4). A refund is kept in
 * the agreement, apart from the payments, so it never reopens the debt.
 */
import { toCents } from './rent';

/** Those of `{ rentalId }`, or of `{ recurringRentalId }`, one `month` ('YYYY-MM') if given. */
export const agreementsOf = (agreements, { rentalId, recurringRentalId, month }) => (
  agreements.filter((a) => (rentalId
    ? a.rentalId === rentalId
    : a.recurringRentalId === recurringRentalId && (!month || a.month.startsWith(month))))
);

export const refundedCents = (agreements) => agreements.reduce(
  (total, a) => total + (a.amount ? toCents(a.amount) : 0),
  0,
);
