import fixture from './__fixtures__/academy.fixture.json';
import createContent from './content';

describe('createContent', () => {
  it('builds the lookups from whatever academy-shaped source it is given', () => {
    const content = createContent(fixture);

    expect(content.getGenreBySlug('salsa').name).toBe('Salsa');
    expect(content.getTeacherById('mishel').initials).toBe('M');
    expect(content.getDayByWeekday(6).name).toBe('Sábado');
    expect(content.getTimeSlotById('t1900').label).toBe('19:00 - 20:00');
    expect(content.getTeachersByGenreId('bachata').map((teacher) => teacher.id)).toEqual(['izquierdo']);
  });

  it('has no holidays unless the source lists them, and freezes what it hands out', () => {
    expect(createContent(fixture).holidays).toEqual([]);

    const content = createContent({ ...fixture, holidays: [{ day: '2026-12-08', name: 'Feriado' }] });

    expect(content.holidays).toEqual([{ day: '2026-12-08', name: 'Feriado' }]);
    expect(() => { content.holidays[0].name = 'Otro'; }).toThrow(TypeError);
  });

  it('has no rental blocks unless the source lists them, and freezes what it hands out', () => {
    expect(createContent(fixture).rentalBlocks).toEqual([]);

    const block = {
      id: 'sala-1:2026-12-08:10:00', date: '2026-12-08', dayId: 'martes', start: '10:00', end: '12:00', room: 'Sala 1', title: null,
    };
    const content = createContent({ ...fixture, rentalBlocks: [block] });

    expect(content.rentalBlocks).toEqual([block]);
    expect(() => { content.rentalBlocks[0].start = '11:00'; }).toThrow(TypeError);
  });

  it('has no single classes unless the source lists them, and freezes what it hands out', () => {
    expect(createContent(fixture).singleClasses).toEqual([]);

    const single = {
      id: 'c1', name: 'Taller de giros de salsa', day: '2026-12-12', placesLeft: 2,
    };
    const content = createContent({ ...fixture, singleClasses: [single] });

    expect(content.singleClasses).toEqual([single]);
    expect(() => { content.singleClasses[0].placesLeft = 3; }).toThrow(TypeError);
  });

  it('has no cancelled single classes unless the source lists them', () => {
    expect(createContent(fixture).cancelledSingleClasses).toEqual([]);
    const cancelled = { id: 'c1', name: 'Taller', date: '2026-12-12' };
    const content = createContent({ ...fixture, cancelledSingleClasses: [cancelled] });
    expect(content.cancelledSingleClasses).toEqual([cancelled]);
  });

  it('keeps classGenres free of rehearsals', () => {
    const content = createContent({
      ...fixture,
      genres: [...fixture.genres, {
        id: 'ensayo', name: 'Ensayo', slug: 'ensayo', kind: 'rehearsal',
      }],
    });

    expect(content.classGenres.map((genre) => genre.id)).toEqual(['salsa', 'bachata']);
  });
});
