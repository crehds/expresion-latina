import paymentStatus from './payments';

describe('paymentStatus (A5)', () => {
  it('is paid when the payments cover the rent', () => {
    expect(paymentStatus({ rentCents: 3000, payments: [{ amount: 10 }, { amount: 20 }] }))
      .toEqual({
        paidCents: 3000, remainingCents: 0, extraCents: 0, status: 'paid',
      });
  });

  it('is pending with the remaining amount when they do not', () => {
    expect(paymentStatus({ rentCents: 3000, payments: [{ amount: 10.1 }] }))
      .toEqual({
        paidCents: 1010, remainingCents: 1990, extraCents: 0, status: 'pending',
      });
  });

  it('is overpaid when the payments go beyond the rent, with the extra and nothing remaining (S3)', () => {
    expect(paymentStatus({ rentCents: 1000, payments: [{ amount: 15 }] }))
      .toEqual({
        paidCents: 1500, remainingCents: 0, extraCents: 500, status: 'overpaid',
      });
  });

  it('is pending with no payments, and when the rent is unknown', () => {
    expect(paymentStatus({ rentCents: 1000, payments: [] }).status).toBe('pending');
    expect(paymentStatus({ rentCents: null, payments: [{ amount: 5 }] }))
      .toEqual({
        paidCents: 500, remainingCents: null, extraCents: 0, status: 'pending',
      });
  });
});
