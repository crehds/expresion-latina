import academy from './academy.json';
import createContent, { ageFrom, uniqueById } from './content';

/**
 * The static academy content, built once at module load. Studio, videos and
 * reviews are read from here; the genres, teachers and schedule come from the
 * database through the catalog's ContentProvider (see src/features/catalog).
 */
const content = createContent(academy);

export const {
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
  getDayByWeekday,
  getDayById,
  getTimeSlotById,
  getGenreById,
  getGenreBySlug,
  getTeacherById,
  getTeachersByGenreId,
  getVideoById,
  getVideosByGenreId,
  getAcademyVideos,
  getVideosByTeacherId,
} = content;

export { ageFrom, uniqueById };
