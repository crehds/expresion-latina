/**
 * The administrator's door to the teachers (S2, S9): the profile, the genres a
 * teacher gives and the account a teacher signs in with. Only an administrator
 * writes these tables and reads `teacher_accounts` (row level security); the
 * database stays the authority, so a refusal comes back as a result code.
 *
 * `createTeachersAdminAdapter(getClient)` calls the lazy client getter only when
 * a method runs, and every method resolves to a result (`ok` / `fail`), never
 * throws, and carries nothing of the backend's error. The photo (`image_key`)
 * and the videos are not written here: they stay as the workbook left them.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';

const toRow = (teacher) => ({
  name: teacher.name,
  short_name: teacher.shortName,
  bio: teacher.bio,
  facebook_url: teacher.facebookUrl,
  instagram_url: teacher.instagramUrl,
  tiktok_url: teacher.tiktokUrl,
  birth_date: teacher.birthDate,
  achievements: teacher.achievements,
});

// An UPDATE or a DELETE that matches no row is a success with no rows to
// PostgREST; both ask for the ids they touched and an empty answer is NOT_FOUND.
const NO_ROW_MATCHED = { code: 'P0002', message: 'no row matched' };

function requireRows(answer) {
  const matched = Array.isArray(answer.data) && answer.data.length > 0;
  return answer.error || matched ? answer : { data: null, error: NO_ROW_MATCHED };
}

export function createTeachersAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  return {
    // A new teacher: its id (the slug of the name) and its place in the list.
    create: (teacher) => run(
      (client) => client.from('teachers').insert({
        id: teacher.id, ...toRow(teacher), position: teacher.position,
      }),
      done,
    ),

    // The profile fields only: the id never changes and neither does the position.
    updateProfile: (teacher) => run(
      async (client) => requireRows(await client
        .from('teachers').update(toRow(teacher)).eq('id', teacher.id).select('id')),
      done,
    ),

    // NOT atomic: two requests. The selected genres are written first (upsert, the
    // selection order as `position`), then the unselected ones are removed. If the
    // first fails nothing changed; if the second fails the teacher keeps genres it
    // should not, and repeating the save finishes the job. Never left with fewer
    // genres than asked for.
    replaceGenres: async (teacherId, genreIds) => {
      if (genreIds.length > 0) {
        const written = await run(
          (client) => client.from('teacher_genres').upsert(
            genreIds.map((genreId, position) => (
              { teacher_id: teacherId, genre_id: genreId, position }
            )),
            { onConflict: 'teacher_id,genre_id' },
          ),
          done,
        );
        if (!written.ok) {
          return written;
        }
      }
      return run(
        (client) => {
          const query = client.from('teacher_genres').delete().eq('teacher_id', teacherId);
          // Ids are slugs (letters, digits, dashes), so the list needs no quoting.
          return genreIds.length > 0 ? query.not('genre_id', 'in', `(${genreIds.join(',')})`) : query;
        },
        done,
      );
    },

    // `courses.teacher_id` restricts the delete: the screen checks first, and the
    // database refuses a teacher a course still uses.
    remove: (id) => run(
      async (client) => requireRows(
        await client.from('teachers').delete().eq('id', id).select('id'),
      ),
      done,
    ),

    listAccountLinks: () => run(
      (client) => client.from('teacher_accounts').select('teacher_id, profile_id'),
      (rows) => (rows ?? []).map((row) => (
        { teacherId: row.teacher_id, profileId: row.profile_id }
      )),
    ),

    link: ({ teacherId, profileId }) => run(
      (client) => client
        .from('teacher_accounts').insert({ teacher_id: teacherId, profile_id: profileId }),
      done,
    ),

    unlink: (teacherId) => run(
      (client) => client.from('teacher_accounts').delete().eq('teacher_id', teacherId),
      done,
    ),
  };
}

export default createTeachersAdminAdapter;
