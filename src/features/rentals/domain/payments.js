/** Rent payments (A5): paid when the payments cover the rent, pending otherwise. Cents. */
import { toCents } from './rent';

/** @param {{rentCents: number|null, payments: {amount: number}[]}} input */
export default function paymentStatus({ rentCents, payments }) {
  const paidCents = payments.reduce((sum, payment) => sum + toCents(payment.amount), 0);
  if (rentCents === null) return { paidCents, remainingCents: null, status: 'pending' };
  return {
    paidCents,
    remainingCents: Math.max(0, rentCents - paidCents),
    status: paidCents >= rentCents ? 'paid' : 'pending',
  };
}
