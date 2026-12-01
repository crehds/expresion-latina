/**
 * Rent payments (A5): paid when the payments cover the rent, overpaid (S3) when they go beyond
 * it, pending otherwise. Cents.
 */
import { toCents } from './rent';

/** @param {{rentCents: number|null, payments: {amount: number}[]}} input */
export default function paymentStatus({ rentCents, payments }) {
  const paidCents = payments.reduce((sum, payment) => sum + toCents(payment.amount), 0);
  if (rentCents === null) {
    return {
      paidCents, remainingCents: null, extraCents: 0, status: 'pending',
    };
  }
  let status = 'pending';
  if (paidCents > rentCents) status = 'overpaid';
  else if (paidCents === rentCents) status = 'paid';
  return {
    paidCents,
    remainingCents: Math.max(0, rentCents - paidCents),
    extraCents: Math.max(0, paidCents - rentCents),
    status,
  };
}
