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
