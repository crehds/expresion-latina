import paymentStatus from './payments';

describe('paymentStatus (A5)', () => {
  it('is paid when the payments cover the rent', () => {
    expect(paymentStatus({ rentCents: 3000, payments: [{ amount: 10 }, { amount: 20 }] }))
      .toEqual({ paidCents: 3000, remainingCents: 0, status: 'paid' });
  });

  it('is pending with the remaining amount when they do not', () => {
    expect(paymentStatus({ rentCents: 3000, payments: [{ amount: 10.1 }] }))
      .toEqual({ paidCents: 1010, remainingCents: 1990, status: 'pending' });
  });

  it('stays paid when overpaid, with nothing remaining', () => {
    expect(paymentStatus({ rentCents: 1000, payments: [{ amount: 15 }] }))
      .toEqual({ paidCents: 1500, remainingCents: 0, status: 'paid' });
  });

  it('is pending with no payments, and when the rent is unknown', () => {
    expect(paymentStatus({ rentCents: 1000, payments: [] }).status).toBe('pending');
    expect(paymentStatus({ rentCents: null, payments: [{ amount: 5 }] }))
      .toEqual({ paidCents: 500, remainingCents: null, status: 'pending' });
  });
});
