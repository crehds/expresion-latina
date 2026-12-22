import { YOUTUBE_EMBED } from '../shared/youtube';
import { resolveVideoAsset, teacherPhoto } from './assets';

/**
 * Freezes deeply, so a component that accidentally mutates shared content
 * fails loudly at the assignment instead of silently corrupting another page.
 * Modules run in strict mode, so the write throws rather than being ignored.
 */
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.getOwnPropertyNames(value).forEach((key) => deepFreeze(value[key]));
    Object.freeze(value);
  }
  return value;
}

function indexById(collection) {
  return new Map(collection.map((entry) => [entry.id, entry]));
}

/** Up to two initials, for teachers the academy has no photo of yet. */
function initialsOf(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

/**
 * Whole years between a birth date and today, or null when the academy has not
 * told us.
 *
 * Derived rather than stored: a typed age is wrong within
 * the year and nothing in the system can tell. Accepts a bare year too, since
 * that is often all anyone knows; the age is then correct to within one.
 *
 * Exported for its own tests. It is called once per teacher when content is
 * built, with today's date, so the only other way to reach its branches would
 * be to fake the clock and rebuild the content for each case.
 */
export function ageFrom(birthDate, today = new Date()) {
  if (!birthDate) return null;

  const [year, month = '01', day = '01'] = birthDate.split('-');
  const born = new Date(Number(year), Number(month) - 1, Number(day));

  if (Number.isNaN(born.getTime())) return null;

  let age = today.getFullYear() - born.getFullYear();

  // Their birthday has not come round yet this year.
  const beforeBirthday = today.getMonth() < born.getMonth()
    || (today.getMonth() === born.getMonth() && today.getDate() < born.getDate());
  if (beforeBirthday) age -= 1;

  return age >= 0 && age < 120 ? age : null;
}

/**
 * Derives every collection and lookup the site reads from an academy-shaped
 * object, which `rowsToAcademy` builds from the rows of the database.
 *
 * @param {object} source `{studio, days, timeSlots, genres, teachers, videos,
 *   sessions, reviews?, holidays?, rentalBlocks?, singleClasses?, cancelledSingleClasses?}`
 */
export default function createContent(source) {
  const studio = deepFreeze({ ...source.studio });

  /**
   * The studio's WhatsApp as a link, or null when it has none.
   *
   * Every contact field but the name can be empty, so the number
   * has to be checked before it is read. That check and the digits-only rule
   * wa.me wants were written out at each of the three call sites, which is two
   * chances to forget the guard and take a route down with a TypeError.
   *
   * The digits, not the text: a text can be non-empty and still carry no
   * number (a dash, a note, a stray space), and testing the text alone produced
   * a wa.me address with nothing behind it.
   */
  const whatsappDigits = (studio.whatsapp ?? '').replace(/\D/g, '');
  const whatsappLink = whatsappDigits ? `https://wa.me/${whatsappDigits}` : null;

  /** Display order is array order; it is independent of the weekday numbers. */
  const days = deepFreeze(source.days.map((day) => ({ ...day })));

  const timeSlots = deepFreeze(
    [...source.timeSlots].sort((a, b) => a.start.localeCompare(b.start)),
  );

  const genres = deepFreeze(source.genres.map((genre) => ({ ...genre })));

  /**
   * Genres students can enrol in. Excludes anything that occupies the schedule
   * without being a dance style, such as a cast rehearsal.
   */
  const classGenres = genres.filter((genre) => genre.kind !== 'rehearsal');

  /** Each teacher carries the URL of their photo, resolved when content is built. */
  const teachers = deepFreeze(
    source.teachers.map((teacher) => ({
      ...teacher,
      image: teacherPhoto(teacher.photoPath, teacher.imageKey),
      initials: initialsOf(teacher.name),
      age: ageFrom(teacher.birthDate),
      achievements: teacher.achievements ?? [],
    })),
  );

  const videos = deepFreeze(
    source.videos.map((video) => ({
      ...video,
      src: video.youtubeId ? `${YOUTUBE_EMBED}${video.youtubeId}` : resolveVideoAsset(video.assetKey),
    })),
  );

  const sessions = deepFreeze(source.sessions.map((session) => ({ ...session })));

  /**
   * What students have said. Empty until the academy adds any, which is why the
   * section that renders them removes itself rather than announcing a gap.
   */
  const reviews = deepFreeze((source.reviews ?? []).map((review) => ({ ...review })));

  const holidays = deepFreeze((source.holidays ?? []).map((holiday) => ({ ...holiday })));

  /** Rented spaces on the public schedule: never sessions, empty when the source has none. */
  const rentalBlocks = deepFreeze((source.rentalBlocks ?? []).map((block) => ({ ...block })));

  /** The academy's single classes not ended yet: empty when the source has none. */
  const singleClasses = deepFreeze((source.singleClasses ?? []).map((single) => ({ ...single })));

  /** The cancelled ones, which only their own page shows. */
  const cancelledSingleClasses = deepFreeze(
    (source.cancelledSingleClasses ?? []).map((single) => ({ ...single })),
  );

  const daysByWeekday = new Map(days.map((day) => [day.weekday, day]));
  const daysById = indexById(days);
  const slotsById = indexById(timeSlots);
  const genresById = indexById(genres);
  const genresBySlug = new Map(genres.map((genre) => [genre.slug, genre]));
  const teachersById = indexById(teachers);

  /**
   * The single replacement for the hardcoded day arrays this codebase used to
   * carry in three places, two of them ordered differently from the third.
   *
   * @param {number} weekday 0 is Sunday, matching Date#getDay()
   */
  const getDayByWeekday = (weekday) => daysByWeekday.get(weekday);

  const getDayById = (id) => daysById.get(id);

  const getTimeSlotById = (id) => slotsById.get(id);

  const getGenreById = (id) => genresById.get(id);

  /** Genres are addressed by slug in the URL, never by display name. */
  const getGenreBySlug = (slug) => genresBySlug.get(slug);

  const getTeacherById = (id) => teachersById.get(id);

  const getTeachersByGenreId = (genreId) => teachers.filter(
    (teacher) => (teacher.genreIds ?? []).includes(genreId),
  );

  const getVideosByGenreId = (genreId) => videos.filter((video) => video.genreId === genreId);

  /**
   * The academy's own reel: footage belonging to the school rather than to one
   * style or one teacher.
   *
   * A genre page with none of its own shows these instead of an empty box. Most
   * styles have no footage yet, so without a fallback the page a visitor
   * reaches by pressing a class is blank more often than not.
   */
  const getAcademyVideos = () => videos.filter((video) => !video.genreId && !video.teacherId);

  const getVideosByTeacherId = (teacherId) => videos.filter(
    (video) => video.teacherId === teacherId,
  );

  return {
    studio,
    whatsappLink,
    days,
    timeSlots,
    genres,
    classGenres,
    teachers,
    videos,
    sessions,
    reviews,
    holidays,
    rentalBlocks,
    singleClasses,
    cancelledSingleClasses,
    getDayByWeekday,
    getDayById,
    getTimeSlotById,
    getGenreById,
    getGenreBySlug,
    getTeacherById,
    getTeachersByGenreId,
    getVideosByGenreId,
    getAcademyVideos,
    getVideosByTeacherId,
  };
}
