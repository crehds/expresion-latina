import {
  blankValues, clashLine, formatContact, holidayOn, momentOf, placesLeft, signupCounts,
  toFields, valuesOf, validateClass,
} from './classModel';

const FILLED = {
  name: 'Taller', genreId: 'salsa', teacherId: 't-1', day: '2026-12-12', startsAt: '19:00', endsAt: '21:00', price: '35.00', places: '20',
};

describe('validateClass', () => {
  it('shows every error at once for an empty form', () => {
    expect(Object.keys(validateClass(blankValues())).sort()).toEqual(
      ['day', 'endsAt', 'genreId', 'name', 'places', 'price', 'startsAt', 'teacherId'],
    );
  });

  it('refuses a price that is not an amount above zero and places below one', () => {
    expect(Object.keys(validateClass({ ...FILLED, price: 'abc', places: '0' })).sort())
      .toEqual(['places', 'price']);
    expect(validateClass({ ...FILLED, price: '0' }).price).toBeDefined();
    expect(validateClass({ ...FILLED, places: '2.5' }).places).toBeDefined();
  });

  it('accepts a comma decimal and a filled form', () => {
    expect(validateClass({ ...FILLED, price: '35,50' })).toEqual({});
  });

  it('keeps the hours inside the opening hours and in order', () => {
    expect(validateClass({ ...FILLED, startsAt: '07:00' }).startsAt).toBeDefined();
    expect(validateClass({ ...FILLED, endsAt: '23:00' }).endsAt).toBeDefined();
    expect(validateClass({ ...FILLED, startsAt: '21:00', endsAt: '19:00' }).endsAt).toBeDefined();
  });

  it('keeps the places at or above the sign-ups taken when editing', () => {
    expect(validateClass({ ...FILLED, places: '5' }, { taken: 6 }).places).toBeDefined();
    expect(validateClass({ ...FILLED, places: '6' }, { taken: 6 })).toEqual({});
  });
});

describe('toFields and valuesOf', () => {
  it('turns the typed values into the save fields', () => {
    expect(toFields({ ...FILLED, price: '35,5' })).toEqual({
      name: 'Taller', genreId: 'salsa', teacherId: 't-1', day: '2026-12-12', startsAt: '19:00', endsAt: '21:00', price: 35.5, places: 20,
    });
  });

  it('fills the form from a saved class with its genre and teacher ids', () => {
    const klass = {
      name: 'Taller', genreId: 'salsa', teacherId: 't-1', day: '2026-12-12', startsAt: '19:00', endsAt: '21:00', price: 35, places: 20,
    };
    expect(valuesOf(klass))
      .toEqual({ ...FILLED, price: '35.00' });
  });
});

describe('what the screens say', () => {
  it('finds the holiday of a day', () => {
    const holidays = [{ day: '2026-12-08', name: 'Inmaculada Concepción' }];
    expect(holidayOn('2026-12-08', holidays)).toEqual(holidays[0]);
    expect(holidayOn('2026-12-09', holidays)).toBeNull();
  });

  it('says what a clash is with', () => {
    expect(clashLine({
      kind: 'course', label: 'Salsa · Principiantes', startsAt: '19:00', endsAt: '20:30',
    })).toBe('Choca con la clase de Salsa · Principiantes, de 19:00 a 20:30.');
    expect(clashLine({
      kind: 'rental', label: 'Alquiler', startsAt: '08:00', endsAt: '09:00',
    }))
      .toBe('Choca con un alquiler, de 08:00 a 09:00.');
    expect(clashLine({
      kind: 'single', label: 'Bachata', startsAt: '08:00', endsAt: '09:00',
    }))
      .toBe('Choca con la clase suelta Bachata, de 08:00 a 09:00.');
  });

  it('counts places left, never below zero', () => {
    expect(placesLeft({ places: 20, taken: 18 })).toBe(2);
    expect(placesLeft({ places: 5, taken: 7 })).toBe(0);
  });

  it('places a class before, during and after, in Lima time', () => {
    const klass = { day: '2026-12-12', startsAt: '19:00', endsAt: '21:00' };
    expect(momentOf(klass, new Date('2026-12-04T05:00:00Z'))).toEqual({ phase: 'before', daysUntil: 8 });
    expect(momentOf(klass, new Date('2026-12-13T01:00:00Z')).phase).toBe('during');
    expect(momentOf(klass, new Date('2026-12-13T02:00:00Z')).phase).toBe('after');
  });

  it('formats a Peruvian phone and leaves anything else', () => {
    expect(formatContact('+51912345678')).toBe('+51 912 345 678');
    expect(formatContact('ana@example.test')).toBe('ana@example.test');
  });

  it('counts the sign-ups by state', () => {
    const rows = [
      { status: 'confirmed', absent: true, paid: 35 }, { status: 'confirmed', absent: false, paid: 0 },
      { status: 'pending' }, { status: 'rejected' }, { status: 'expired' },
      {
        status: 'confirmed', absent: false, paid: 35, agreement: { id: 'g-1' },
      },
    ];
    expect(signupCounts(rows)).toEqual({
      all: 6, pending: 1, confirmed: 2, agreed: 1, expired: 1, absent: 1, paid: 1, unpaid: 2,
    });
  });
});
