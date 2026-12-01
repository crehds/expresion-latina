import { monthRowsOf } from './recurringView';

// Tuesdays 19:00-21:00 from 2026-12-01, S/ 300 agreed a month, cancelled from 2027-01-01.
const RECURRING = {
  id: 'g1',
  roomId: 'sala-1',
  renterId: 'r1',
  renterName: 'Ana',
  weekdays: [2],
  startsAt: '19:00:00',
  endsAt: '21:00:00',
  startsOn: '2026-12-01',
  endsOn: null,
  monthlyRent: 300,
  publicTitle: null,
  cancelledFrom: '2027-01-01',
};
const payment = (month, amount) => ({
  id: `p-${month}`, recurringRentalId: 'g1', rentalId: null, month: `${month}-01`, amount, method: 'cash', paidOn: `${month}-02`,
});

describe('monthRowsOf', () => {
  // S1 of odd/tasks/rentals-open-decisions: cancelling keeps the payments, so they stay in sight.
  it('keeps a month that has payments after the rental was cancelled, owing nothing', () => {
    const rows = monthRowsOf({
      recurring: RECURRING, own: [], rates: [], payments: [payment('2027-01', 250)], today: '2026-12-01',
    });

    expect(rows.map((row) => row.month)).toEqual(['2026-12', '2027-01']);
    const january = rows[1];
    expect(january.dates).toEqual([]);
    expect(january.rentCents).toBe(0);
    expect(january.paidCents).toBe(25000);
    expect(january.status).toBe('overpaid');
    expect(january.extraCents).toBe(25000);
  });

  it('adds no month that has no payments after the rental was cancelled', () => {
    const rows = monthRowsOf({
      recurring: RECURRING, own: [], rates: [], payments: [], today: '2026-12-01',
    });

    expect(rows.map((row) => row.month)).toEqual(['2026-12']);
  });
});
