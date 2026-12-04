import buildOffers from './offers';
import {
  AFTER_BACHATA_STARTED, BEFORE, packages, rows,
} from './offersFixture.testutil';

const byId = (list, id) => list.find((offer) => offer.id === id);

describe('a course whose current cycle has not started', () => {
  const { courses } = buildOffers({ rows, packages, now: BEFORE });
  const salsa = byId(courses, 'c-salsa');

  it('offers that cycle with its price, name, days and hours', () => {
    expect(salsa).toMatchObject({
      name: 'Salsa · Principiantes',
      when: 'Lun y Mié 19:00–20:30',
      price: 160,
      cycleLabel: 'diciembre de 2026',
      started: false,
    });
  });

  it('counts the classes without the holiday, and says which day is skipped', () => {
    expect(salsa.classes).toHaveLength(8);
    expect(salsa.classes.map((c) => c.date)).not.toContain('2026-12-09');
    expect(salsa.skipped).toEqual(['El miércoles 9 de diciembre es feriado: no hay clase.']);
    expect(salsa.datesText).toBe('mié 2, lun 7, lun 14, mié 16, lun 21, mié 23, lun 28, mié 30 de diciembre.');
  });
});

describe('a course whose current cycle started on Tuesday 1 at 19:00, seen at 20:00', () => {
  const { courses } = buildOffers({ rows, packages, now: AFTER_BACHATA_STARTED });

  it('offers January and says the current cycle started', () => {
    expect(byId(courses, 'c-bachata')).toMatchObject({
      cycleLabel: 'enero de 2027', price: 180, started: true,
    });
  });

  it('keeps offering a cycle that has not started for the course that has none started', () => {
    expect(byId(courses, 'c-salsa')).toMatchObject({ cycleLabel: 'diciembre de 2026', started: false });
  });
});

it('offers no course whose offered cycle has no price', () => {
  const unpriced = {
    ...rows,
    courseCycles: rows.courseCycles.map((c) => (c.id === 'sal-dic' ? { ...c, monthly_price: null } : c)),
  };
  expect(byId(buildOffers({ rows: unpriced, packages, now: BEFORE }).courses, 'c-salsa')).toBeUndefined();
});

describe('a package', () => {
  it('follows its courses: the first month all of them can be taken, with the total classes', () => {
    const offer = byId(buildOffers({ rows, packages, now: BEFORE }).packages, 'pk-sb');
    expect(offer).toMatchObject({
      name: 'Salsa + Bachata', price: 300, cycleLabel: 'diciembre de 2026', started: false,
    });
    expect(offer.parts.map((p) => p.name)).toEqual(['Salsa · Principiantes', 'Bachata · Intermedio']);
  });

  it('moves to January once one of its courses started in December', () => {
    const offer = byId(buildOffers({ rows, packages, now: AFTER_BACHATA_STARTED }).packages, 'pk-sb');
    expect(offer).toMatchObject({ cycleLabel: 'enero de 2027', started: true });
  });
});

describe('a cycle that starts in the last days of a month', () => {
  it('counts in the next month and writes each month of its dates', () => {
    const late = {
      ...rows,
      courseCycles: [{
        id: 'sal-x', course_id: 'c-salsa', starts_on: '2026-12-28', ends_on: '2027-01-31', monthly_price: 160,
      }],
      cycleSlots: rows.cycleSlots
        .filter((slot) => slot.cycle_id === 'sal-ene')
        .map((slot) => ({ ...slot, cycle_id: 'sal-x' })),
    };

    const salsa = byId(buildOffers({ rows: late, packages: [], now: BEFORE }).courses, 'c-salsa');

    expect(salsa.cycleLabel).toBe('enero de 2027');
    expect(salsa.datesText).toBe(
      'lun 28, mié 30 de diciembre; lun 4, mié 6, lun 11, mié 13, lun 18, mié 20, lun 25, mié 27 de enero.',
    );
  });
});
