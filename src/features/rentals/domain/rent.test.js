import { classesRentCents, defaultRentCents, monthRentCents } from './rent';

const flat = [{ startsAt: '08:00', endsAt: '22:30', hourlyPrice: 15 }];
const split = [
  { startsAt: '08:00', endsAt: '18:00', hourlyPrice: 10 },
  { startsAt: '18:00', endsAt: '22:30', hourlyPrice: 20 },
];

describe('defaultRentCents (A3)', () => {
  it('is hours x hourly price in integer cents', () => {
    expect(defaultRentCents({ startsAt: '19:00', endsAt: '21:00' }, flat)).toBe(3000);
    expect(defaultRentCents({ startsAt: '19:00:00', endsAt: '20:30:00' }, flat)).toBe(2250);
  });

  it('prices each part of the block at the rate of its range', () => {
    expect(defaultRentCents({ startsAt: '17:00', endsAt: '19:00' }, split)).toBe(3000);
  });

  it('is null when a part has no rate, and with no rates', () => {
    expect(defaultRentCents({ startsAt: '07:00', endsAt: '09:00' }, flat)).toBeNull();
    expect(defaultRentCents({ startsAt: '19:00', endsAt: '20:00' }, [])).toBeNull();
  });

  it('rounds to a whole cent', () => {
    expect(defaultRentCents({ startsAt: '10:00', endsAt: '10:20' }, [{ startsAt: '08:00', endsAt: '22:30', hourlyPrice: 10 }])).toBe(333);
  });
});

describe('monthRentCents (A4)', () => {
  const classes = [
    { date: '2026-12-07', startsAt: '19:00', endsAt: '21:00' },
    { date: '2026-12-14', startsAt: '19:00', endsAt: '21:00' },
  ];

  it('sums the default rent of the month row classes', () => {
    expect(classesRentCents(classes, flat)).toBe(6000);
    expect(monthRentCents({ monthlyRent: null, classes }, flat)).toBe(6000);
  });

  it('prefers the course monthly rent when set, even 0', () => {
    expect(monthRentCents({ monthlyRent: 250, classes }, flat)).toBe(25000);
    expect(monthRentCents({ monthlyRent: 0, classes }, flat)).toBe(0);
  });

  it('is null when a class has no rate', () => {
    expect(monthRentCents({ monthlyRent: null, classes }, [])).toBeNull();
  });
});
