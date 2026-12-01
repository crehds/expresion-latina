import {
  isProrated, occurrencesOf, recurringMonthRentCents, recurringMonthRows,
} from './recurrence';

// Tuesdays 19:00-21:00 from 2026-12-01 (a Tuesday), no end. Times as the database prints them.
const TUESDAYS = {
  id: 'g1',
  roomId: 'sala-1',
  renterId: 'r1',
  renterName: 'Ana',
  weekdays: [2],
  startsAt: '19:00:00',
  endsAt: '21:00:00',
  startsOn: '2026-12-01',
  endsOn: null,
  monthlyRent: null,
  publicTitle: 'Salsa con Ana',
  cancelledFrom: null,
};
const dates = (from, count) => Array.from(
  { length: count },
  (_, i) => new Date(Date.UTC(2026, 11, from + i)).toISOString().slice(0, 10),
);

describe('occurrencesOf (S11)', () => {
  it('gives one rental-shaped item per matching date, with HH:MM times and the id <recurring>:<date>', () => {
    const out = occurrencesOf([TUESDAYS], [], dates(1, 15));
    expect(out.map((item) => item.date)).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
    expect(out[0]).toEqual({
      id: 'g1:2026-12-01',
      recurringId: 'g1',
      roomId: 'sala-1',
      date: '2026-12-01',
      startsAt: '19:00',
      endsAt: '21:00',
      renterId: 'r1',
      renterName: 'Ana',
      publicTitle: 'Salsa con Ana',
    });
  });

  it('does not occur before it starts, after its end, or from the day it was cancelled', () => {
    const early = occurrencesOf([{ ...TUESDAYS, startsOn: '2026-12-09' }], [], dates(1, 31));
    expect(early.map((item) => item.date)).toEqual(['2026-12-15', '2026-12-22', '2026-12-29']);
    const ended = occurrencesOf([{ ...TUESDAYS, endsOn: '2026-12-08' }], [], dates(1, 31));
    expect(ended.map((item) => item.date)).toEqual(['2026-12-01', '2026-12-08']);
    const cancelled = occurrencesOf([{ ...TUESDAYS, cancelledFrom: '2026-12-15' }], [], dates(1, 31));
    expect(cancelled.map((item) => item.date)).toEqual(['2026-12-01', '2026-12-08']);
    const both = occurrencesOf([{ ...TUESDAYS, endsOn: '2026-12-31', cancelledFrom: '2026-12-09' }], [], dates(1, 31));
    expect(both.map((item) => item.date)).toEqual(['2026-12-01', '2026-12-08']);
  });

  it('leaves out a cancelled date of that repeating rental only', () => {
    const cancellations = [
      { recurringRentalId: 'g1', date: '2026-12-08' },
      { recurringRentalId: 'other', date: '2026-12-15' },
    ];
    expect(occurrencesOf([TUESDAYS], cancellations, dates(1, 15)).map((item) => item.date))
      .toEqual(['2026-12-01', '2026-12-15']);
  });

  it('takes several weekdays, 0 = Sunday', () => {
    const out = occurrencesOf([{ ...TUESDAYS, weekdays: [0, 2] }], [], dates(1, 7));
    expect(out.map((item) => item.date)).toEqual(['2026-12-01', '2026-12-06']);
  });
});

describe('recurringMonthRows (S11)', () => {
  it('gives the month, its dates and class count, from the month it starts to the month of `until`', () => {
    const rows = recurringMonthRows(TUESDAYS, [], { until: '2027-01-31' });
    expect(rows.map((row) => [row.month, row.classCount])).toEqual([['2026-12', 5], ['2027-01', 4]]);
    expect(rows[0].dates).toEqual(['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
  });

  it('stops at its own last day when that comes first, and skips cancelled dates', () => {
    const rows = recurringMonthRows(
      { ...TUESDAYS, cancelledFrom: '2027-01-10' },
      [{ recurringRentalId: 'g1', date: '2026-12-15' }],
      { until: '2027-03-31' },
    );
    expect(rows.map((row) => [row.month, row.classCount])).toEqual([['2026-12', 4], ['2027-01', 1]]);
  });

  it('has no rows when it starts after `until`', () => {
    expect(recurringMonthRows(TUESDAYS, [], { until: '2026-11-30' })).toEqual([]);
  });
});

describe('recurringMonthRentCents', () => {
  const rates = [{ startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40 }];

  it('December of "Tuesdays 7 to 9": 5 x 2 h x 40 = 400', () => {
    const [december] = recurringMonthRows(TUESDAYS, [], { until: '2026-12-31' });
    expect(recurringMonthRentCents(TUESDAYS, december, rates)).toBe(40000);
  });

  it('counts only the dates not cancelled, and uses the agreed monthly rent when there is one', () => {
    const cancellations = [{ recurringRentalId: 'g1', date: '2026-12-08' }];
    const [december] = recurringMonthRows(TUESDAYS, cancellations, { until: '2026-12-31' });
    expect(recurringMonthRentCents(TUESDAYS, december, rates)).toBe(32000);
    // Dec 2026 has 5 Tuesdays and keeps 4: the agreed 250 is charged for 4 of 5.
    expect(recurringMonthRentCents({ ...TUESDAYS, monthlyRent: 250 }, december, rates)).toBe(20000);
  });

  it('owes nothing for a month with no dates left, even with an agreed monthly rent', () => {
    const cancellations = ['01', '08', '15', '22', '29']
      .map((day) => ({ recurringRentalId: 'g1', date: `2026-12-${day}` }));
    const [december] = recurringMonthRows(TUESDAYS, cancellations, { until: '2026-12-31' });
    expect(december.dates).toEqual([]);
    expect(recurringMonthRentCents({ ...TUESDAYS, monthlyRent: 250 }, december, rates)).toBe(0);
  });
});

describe('an agreed monthly rent is charged for the dates the month keeps (S2)', () => {
  const FRIDAYS = {
    ...TUESDAYS, weekdays: [5], startsOn: '2026-11-17', monthlyRent: 300,
  };
  const monthOf = (recurring, cancellations, month) => recurringMonthRows(
    recurring,
    cancellations,
    { until: `${month}-28` },
  ).find((row) => row.month === month);

  it('counts the dates its weekdays have in the whole calendar month', () => {
    expect(monthOf(FRIDAYS, [], '2026-11').dates).toHaveLength(2);
    expect(monthOf(FRIDAYS, [], '2026-11').monthDateCount).toBe(4);
  });

  it('starting on 17 November: 2 of 4 Fridays = S/ 150.00', () => {
    const row = monthOf(FRIDAYS, [], '2026-11');
    expect(recurringMonthRentCents(FRIDAYS, row, [])).toBe(15000);
    expect(isProrated(FRIDAYS, row)).toBe(true);
  });

  it('December with one Friday cancelled: 3 of 4 = S/ 225.00', () => {
    const cancellations = [{ recurringRentalId: 'g1', date: '2026-12-11' }];
    const row = monthOf(FRIDAYS, cancellations, '2026-12');
    expect(recurringMonthRentCents(FRIDAYS, row, [])).toBe(22500);
    expect(isProrated(FRIDAYS, row)).toBe(true);
  });

  it('is rounded to the cent and takes several weekdays', () => {
    const twoDays = { ...FRIDAYS, weekdays: [2, 5], monthlyRent: 100 };
    // Nov 2026 has 4 Tuesdays and 4 Fridays = 8; from the 17th it keeps Tue 17, 24 and Fri 20, 27.
    const row = monthOf(twoDays, [], '2026-11');
    expect(row.monthDateCount).toBe(8);
    expect(recurringMonthRentCents(twoDays, row, [])).toBe(5000);
    expect(recurringMonthRentCents({ ...twoDays, monthlyRent: 100.01 }, row, [])).toBe(5001);
  });

  it('a month that keeps every date charges the agreed rent, and is not prorated', () => {
    const row = monthOf(FRIDAYS, [], '2026-12');
    expect(recurringMonthRentCents(FRIDAYS, row, [])).toBe(30000);
    expect(isProrated(FRIDAYS, row)).toBe(false);
  });

  it('a month that keeps none charges nothing, and is not prorated', () => {
    const cancellations = ['04', '11', '18', '25']
      .map((day) => ({ recurringRentalId: 'g1', date: `2026-12-${day}` }));
    const row = monthOf(FRIDAYS, cancellations, '2026-12');
    expect(recurringMonthRentCents(FRIDAYS, row, [])).toBe(0);
    expect(isProrated(FRIDAYS, row)).toBe(false);
  });

  it('a rental priced by the hourly rate is charged per date, never prorated', () => {
    const hourly = { ...FRIDAYS, monthlyRent: null };
    const row = monthOf(hourly, [], '2026-11');
    expect(recurringMonthRentCents(hourly, row, [{ startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40 }])).toBe(16000);
    expect(isProrated(hourly, row)).toBe(false);
  });
});
