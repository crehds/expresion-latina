import academy from './academy.json';
import {
  ageFrom,
  days,
  classGenres,
  genres,
  getDayByWeekday,
  getGenreById,
  getGenreBySlug,
  getTeacherById,
  getTeachersByGenreId,
  studio,
  teachers,
} from './index';

describe('academy data layer', () => {
  // This codebase carried three hardcoded day arrays, two of them ordered
  // Sunday-first and one Monday-first, and compared them by array index.
  // These are the regression tests for that; do not delete them.
  describe('getDayByWeekday', () => {
    it.each([
      [0, 'Domingo'],
      [1, 'Lunes'],
      [3, 'Miércoles'],
      [6, 'Sábado'],
    ])('maps Date#getDay() %i to %s', (weekday, name) => {
      expect(getDayByWeekday(weekday).name).toBe(name);
    });

    it('keeps display order independent of the weekday numbers', () => {
      expect(days.map((day) => day.name)).toEqual([
        'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo',
      ]);
      expect(days[0].weekday).toBe(1);
      expect(days[6].weekday).toBe(0);
    });

    it('returns undefined for a weekday that does not exist', () => {
      expect(getDayByWeekday(9)).toBeUndefined();
    });
  });

  describe('genres', () => {
    it('finds a genre by slug rather than by display name', () => {
      expect(getGenreBySlug('latin-urban').name).toBe('Latin Urban');
    });

    it('gives every genre a url-safe slug', () => {
      genres.forEach((genre) => {
        expect(genre.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(encodeURIComponent(genre.slug)).toBe(genre.slug);
      });
    });

    it('leaves rehearsals out of the genres students can enrol in', () => {
      expect(genres.some((genre) => genre.id === 'ensayo-elenco')).toBe(true);
      expect(classGenres.some((genre) => genre.id === 'ensayo-elenco')).toBe(false);
    });

    it('returns undefined for an unknown id or slug', () => {
      expect(getGenreById('tango')).toBeUndefined();
      expect(getGenreBySlug('tango')).toBeUndefined();
    });
  });

  describe('teachers', () => {
    it('resolves a bundled image for every teacher that has one on file', () => {
      teachers.filter((teacher) => teacher.imageKey).forEach((teacher) => {
        expect(typeof teacher.image).toBe('string');
        expect(teacher.image.length).toBeGreaterThan(0);
      });
    });

    // Teaching here does not depend on the academy having a photo.
    it('gives a teacher with no photo initials to be drawn with', () => {
      const withoutPhoto = teachers.filter((teacher) => !teacher.imageKey);

      expect(withoutPhoto.length).toBeGreaterThan(0);
      withoutPhoto.forEach((teacher) => {
        expect(teacher.image).toBeUndefined();
        expect(teacher.initials).toMatch(/^[A-ZÁÉÍÓÚÑ]{1,2}$/);
      });
    });

    it('finds the teachers of a genre', () => {
      expect(getTeachersByGenreId('salsa').map((t) => t.name)).toEqual(['Mishel Fernández', 'Omar López']);
    });

    it('returns an empty list for a genre nobody teaches', () => {
      expect(getTeachersByGenreId('urban-style')).toEqual([]);
    });

    it('returns undefined for an unknown teacher', () => {
      expect(getTeacherById('nadie')).toBeUndefined();
    });
  });

  /*
   * Four decision points and nothing asserted any of them. The value is only
   * observable as teachers[].age, printed in the panel as "<n> años", and it
   * is computed once at module load from the real clock — so a wrong branch
   * produces a plausible number that nothing contradicts.
   *
   * The reference date is passed in, which is what makes every case below
   * deterministic rather than a function of the day the suite runs.
   */
  describe('ageFrom', () => {
    const on = (iso) => new Date(`${iso}T12:00:00`);

    it('says nothing when the academy has no date', () => {
      expect(ageFrom(null, on('2026-01-15'))).toBeNull();
      expect(ageFrom('', on('2026-01-15'))).toBeNull();
    });

    it('counts a birthday already past this year', () => {
      expect(ageFrom('1998-03-14', on('2026-06-01'))).toBe(28);
    });

    it('does not count a birthday still to come', () => {
      expect(ageFrom('1998-03-14', on('2026-01-15'))).toBe(27);
    });

    it('counts the birthday itself', () => {
      expect(ageFrom('1998-03-14', on('2026-03-14'))).toBe(28);
    });

    it('does not count the day before', () => {
      expect(ageFrom('1998-03-14', on('2026-03-13'))).toBe(27);
    });

    it('treats a bare year as the first of January', () => {
      expect(ageFrom('1998', on('2026-01-01'))).toBe(28);
      expect(ageFrom('1998', on('2025-12-31'))).toBe(27);
    });

    it('says nothing for a date it cannot read', () => {
      expect(ageFrom('marzo', on('2026-01-15'))).toBeNull();
    });

    it('says nothing rather than a negative age for a date in the future', () => {
      expect(ageFrom('2030-01-01', on('2026-01-15'))).toBeNull();
    });

    it('says nothing for an age no dancer has', () => {
      expect(ageFrom('1850-01-01', on('2026-01-15'))).toBeNull();
    });
  });

  describe('the whatsapp link', () => {
    /*
     * The number is fed in rather than read out. An earlier version of the
     * first test rebuilt its expected value with the same expression the
     * module uses and wrapped the whole thing in a branch on the committed
     * data, so it could not fail for any input and said nothing when the
     * studio had no number.
     */
    async function linkFor(whatsapp) {
      vi.resetModules();
      vi.doMock('./academy.json', () => ({
        default: { ...academy, studio: { ...academy.studio, whatsapp } },
      }));

      const { whatsappLink: link } = await import('./index');
      vi.doUnmock('./academy.json');

      return link;
    }

    it('strips the formatting wa.me will not accept', async () => {
      expect(await linkFor('+51 960 507 583')).toBe('https://wa.me/51960507583');
    });

    it('strips punctuation a workbook is just as likely to carry', async () => {
      expect(await linkFor('+51 (960) 507-583')).toBe('https://wa.me/51960507583');
    });

    it('leaves a number that needs no cleaning alone', async () => {
      expect(await linkFor('51960507583')).toBe('https://wa.me/51960507583');
    });

    /*
     * Not an endorsement of this output — it is the reason normaliseWhatsapp
     * exists in the importer. This module strips and links whatever it is
     * given, so a number stored without a country code still builds a wa.me
     * address nobody can open. Only values that came through an import carry
     * the fix; a hand-edited academy.json does not, and this pins what the
     * footer and the hero would render if one ever did.
     */
    it('still builds an undialable link for a number no import normalised', async () => {
      expect(await linkFor('960 507 583')).toBe('https://wa.me/960507583');
    });

    /*
     * A cell can be non-empty and still carry no number: a dash, a note, a
     * stray space. Stripping those leaves nothing, and a link to wa.me with
     * no number behind it is the "link to nowhere" the case below is named
     * for — the footer and the hero both branch on this value alone.
     */
    it.each(['-', 'n/a', '   ', 'preguntar por WhatsApp'])(
      'is null for %j, which carries no number at all',
      async (value) => {
        expect(await linkFor(value)).toBeNull();
      },
    );

    it('is null, never a link to nowhere, when the studio has no number', async () => {
      expect(await linkFor(null)).toBeNull();
    });
  });

  describe('immutability', () => {
    it('refuses writes to a collection', () => {
      expect(() => { teachers.push({}); }).toThrow();
    });

    it('refuses writes to a nested entity', () => {
      expect(() => { genres[0].name = 'Tango'; }).toThrow();
    });

    it('refuses writes to the studio details', () => {
      expect(() => { studio.name = 'Otra'; }).toThrow();
    });
  });
});
