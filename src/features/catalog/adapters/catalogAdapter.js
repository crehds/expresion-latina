/**
 * The door between the public site and the catalog tables in Supabase (S2, S11):
 * genres, teachers, the holidays, the rooms and the courses with their weekly
 * slots. Anyone can read them; nothing here writes.
 *
 * `createCatalogAdapter(getClient)` takes the lazy client getter and calls it
 * only when `loadCatalog` runs. It resolves to a result (`ok` / `fail`) and never
 * throws. The rows leave as the database names them; `rowsToAcademy` shapes them.
 * The price and the cycles of a course are not read: the public site shows neither.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';

// Result key, table and the columns read. Each table answers on its own request.
const TABLES = [
  ['genres', 'genres', 'id, name, kind, description, accent_color, video_ids, position'],
  ['teachers', 'teachers', 'id, name, short_name, image_key, bio, facebook_url, instagram_url, tiktok_url, birth_date, achievements, video_ids, position'],
  ['teacherGenres', 'teacher_genres', 'teacher_id, genre_id, position'],
  ['holidays', 'holidays', 'day, name'],
  ['courses', 'courses', 'id, genre_id, teacher_id, room_id, level, note, starts_on, ends_on'],
  ['courseSlots', 'course_slots', 'id, course_id, weekday, starts_at, ends_at'],
  ['rooms', 'rooms', 'id, name'],
];

export function createCatalogAdapter(getClient) {
  const run = createRequestRunner(getClient);

  return {
    loadCatalog: () => run(
      async (client) => {
        const answers = await Promise.all(
          TABLES.map(([, table, columns]) => client.from(table).select(columns)),
        );
        const failed = answers.find((answer) => answer.error);
        if (failed) {
          return { data: null, error: failed.error };
        }
        return {
          data: Object.fromEntries(TABLES.map(([key], index) => [key, answers[index].data ?? []])),
          error: null,
        };
      },
      (rows) => rows,
    ),
  };
}

export default createCatalogAdapter;
