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

  describe('videos', () => {
    const video = (id, place = {}) => ({
      id, title: id, assetKey: 'video_corto.mp4', genreId: null, teacherId: null, ...place,
    });
    const content = createContent({
      ...fixture,
      videos: [video('reel'), video('of-genre', { genreId: 'salsa' }), video('of-teacher', { teacherId: 'mishel' }), video('of-gone', { genreId: 'gone' })],
    });
    const ids = (videos) => videos.map(({ id }) => id);

    it('gives a genre and a teacher their own', () => {
      expect(ids(content.getVideosByGenreId('salsa'))).toEqual(['of-genre']);
      expect(ids(content.getVideosByTeacherId('mishel'))).toEqual(['of-teacher']);
      expect(content.getVideosByGenreId('bachata')).toEqual([]);
    });

    // A genre page with no footage of its own shows these, so it is never an empty box.
    it('keeps the ones of neither a genre nor a teacher as the academy\'s own', () => {
      expect(ids(content.getAcademyVideos())).toEqual(['reel']);
    });

    it('resolves a file of the site to its address, and a YouTube video to its frame', () => {
      expect(content.videos[0].src).toMatch(/video_corto.*\.mp4/);

      const [youtube] = createContent({
        ...fixture, videos: [{ ...video('yt'), assetKey: null, youtubeId: 'AbCdEf12345' }],
      }).videos;
      expect(youtube.src).toBe('https://www.youtube-nocookie.com/embed/AbCdEf12345');
    });
  });

  describe('teacher photos', () => {
    const imageOf = (fields) => createContent({
      ...fixture, teachers: [{ id: 'mary', name: 'Mary Sol', ...fields }],
    }).teachers[0].image;

    beforeEach(() => {
      vi.stubEnv('VITE_SUPABASE_URL', 'https://abc.supabase.co');
      vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    });
    afterEach(() => vi.unstubAllEnvs());

    it('shows the uploaded photo, else the one in the repository, else none', () => {
      expect(imageOf({ photoPath: 'uuid.jpg', imageKey: 'ladies_mary.jpg' }))
        .toBe('https://abc.supabase.co/storage/v1/object/public/teacher-photos/uuid.jpg');
      expect(imageOf({ photoPath: null, imageKey: 'ladies_mary.jpg' })).toMatch(/ladies_mary.*\.jpg/);
      expect(imageOf({ photoPath: null, imageKey: null })).toBeUndefined();
    });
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
