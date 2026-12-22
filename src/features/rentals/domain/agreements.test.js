import { agreementsOf, refundedCents } from './agreements';
import paymentStatus from './payments';

const agreements = [
  { id: 'a', rentalId: 'r1', amount: 20.1 },
  { id: 'b', rentalId: 'r1', amount: null },
  { id: 'c', rentalId: 'r2', amount: 5 },
  {
    id: 'd', recurringRentalId: 'w1', month: '2026-12-01', amount: 80.2,
  },
  {
    id: 'e', recurringRentalId: 'w1', month: '2026-11-01', amount: 1,
  },
];
const ids = (list) => list.map((a) => a.id);

describe('agreements', () => {
  it('are those of one rental, or of one month of a repeating rental', () => {
    expect(ids(agreementsOf(agreements, { rentalId: 'r1' }))).toEqual(['a', 'b']);
    expect(ids(agreementsOf(agreements, { recurringRentalId: 'w1', month: '2026-12' }))).toEqual(['d']);
    expect(ids(agreementsOf(agreements, { recurringRentalId: 'w1' }))).toEqual(['d', 'e']);
  });

  it('add up what was returned, and a refund never reopens the debt', () => {
    expect(refundedCents(agreementsOf(agreements, { rentalId: 'r1' }))).toBe(2010);
    expect(paymentStatus({ rentCents: 8000, payments: [{ amount: 80 }] }).remainingCents).toBe(0);
  });
});
