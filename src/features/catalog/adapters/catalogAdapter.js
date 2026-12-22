/**
 * The door between the public site and the catalog tables in Supabase (S2, S11):
 * genres, teachers, the holidays, the rooms, the courses, their cycles, the
 * weekly slots of each cycle, the cancelled dates, the replaced teachers, the rental blocks and
 * the single classes; and the site content beside them: the studio, the videos and the reviews.
 * Anyone can read them; nothing here writes.
 *
 * `createCatalogAdapter(fetchRows)` takes the reader of one public table
 * (`fetchPublicRows`), a plain request, so the public pages never download
 * supabase-js. The administration reads the catalog here too: every catalog
 * select policy lets anon read every row, so it sees the same rows.
 * `loadCatalog` resolves to a result (`ok` / `fail`) and never throws; a failure
 * carries the result code and nothing of the error. The rows leave as the
 * database names them; `rowsToAcademy` shapes them. The only prices read are a
 * cycle's monthly price, which the public enrollment page shows (delivery 3, S7), and a single
 * class's price.
 */
import { fail, ok, toResultCode } from '../../../shared/backend/resultCodes';

// Result key, table and the columns read. Each table answers on its own request.
const TABLES = [
  ['genres', 'genres', 'id, name, kind, description, accent_color, position'],
  ['teachers', 'teachers', 'id, name, short_name, image_key, photo_path, bio, facebook_url, instagram_url, tiktok_url, birth_date, achievements, position'],
  ['teacherGenres', 'teacher_genres', 'teacher_id, genre_id, position'],
  ['holidays', 'holidays', 'day, name'],
  ['courses', 'courses', 'id, genre_id, teacher_id, room_id, level, note, starts_on, ends_on'],
  ['courseCycles', 'course_cycles', 'id, course_id, starts_on, ends_on, monthly_price'],
  ['cycleSlots', 'cycle_slots', 'id, cycle_id, weekday, starts_at, ends_at'],
  ['rooms', 'rooms', 'id, name'],
  // The id lets a member's agreement name its cancelled class
  // (odd/tasks/cancellation-agreements S6 D4).
  ['classCancellations', 'class_cancellations', 'id, course_id, date, starts_at'],
  // A class moved to another date and time; the reason is admin only and never read here.
  ['classPostponements', 'class_postponements', 'id, course_id, date, starts_at, new_date, new_starts_at, new_ends_at'],
  // Who gives a class instead of its titular; the internal note is admin only and never read here
  // (odd/tasks/teacher-replacements S4).
  ['classReplacements', 'class_replacements', 'course_id, date, starts_at, teacher_id'],
  // The public view of rentals: no renter, rent or note (odd/tasks/business-model-d2-rentals S9).
  ['rentalBlocks', 'rental_blocks', 'room_id, date, starts_at, ends_at, title'],
  // The public view of the academy's single classes that have not ended: no sign-up, only the
  // places left (odd/tasks/business-model-d5-single-classes S12).
  ['singleClassOffers', 'single_class_offers', 'id, name, genre_id, teacher_id, day, starts_at, ends_at, price, places, places_left, moved_from_day, moved_from_starts_at, moved_from_ends_at'],
  // The cancelled ones, for whoever opens their link; the reason is admin only
  // (odd/tasks/single-class-rental-changes S1).
  ['cancelledSingleClasses', 'cancelled_single_classes', 'id, name, day, starts_at, ends_at'],
  // The site content (odd/tasks/site-content-db S1): the studio is one row.
  ['studio', 'studio', 'name, address, city, country, whatsapp, email, facebook_url, instagram_url, map_embed_url'],
  ['videos', 'videos', 'id, title, asset_key, youtube_id, genre_id, teacher_id, position'],
  ['reviews', 'reviews', 'id, author, body, source, source_url, position'],
];

export function createCatalogAdapter(fetchRows) {
  return {
    loadCatalog: async () => {
      try {
        const answers = await Promise.all(
          TABLES.map(([, table, columns]) => fetchRows(table, columns)),
        );
        return ok(Object.fromEntries(TABLES.map(([key], index) => [key, answers[index] ?? []])));
      } catch (error) {
        return fail(toResultCode(error));
      }
    },
  };
}

export default createCatalogAdapter;
