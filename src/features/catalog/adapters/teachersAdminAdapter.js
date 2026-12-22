/**
 * The administrator's door to the teachers (S2, S9): the profile, the genres a
 * teacher gives and the account a teacher signs in with. Only an administrator
 * writes these tables and reads `teacher_accounts` (row level security); the
 * database stays the authority, so a refusal comes back as a result code.
 *
 * `createTeachersAdminAdapter(getClient)` calls the lazy client getter only when
 * a method runs, and every method resolves to a result (`ok` / `fail`), never
 * throws, and carries nothing of the backend's error. The uploaded photo is saved
 * with the profile; `image_key`, the photo that is a file of the repository, is
 * not written here.
 */
import { TEACHER_PHOTOS_BUCKET } from '../../../data/assets';
import createImageBucket from '../../../shared/backend/imageBucket';
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from './requireRows';

const photos = createImageBucket(TEACHER_PHOTOS_BUCKET);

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
    // `photo` is a new one, `null` to take away the current one (`photoPath`), or
    // nothing to leave it.
    updateProfile: (teacher) => run(async (client) => {
      const write = async (values) => requireRows(await client
        .from('teachers').update({ ...toRow(teacher), ...values }).eq('id', teacher.id).select('id'));
      if (teacher.photo === undefined) return write({});
      const replace = async (path) => {
        const answer = await write({ photo_path: path });
        if (!answer.error && teacher.photoPath) await photos.discard(client, teacher.photoPath);
        return answer;
      };
      return teacher.photo ? photos.uploadFor(client, teacher.photo, replace) : replace(null);
    }, done),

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
      async (client) => {
        const answer = requireRows(
          await client.from('teachers').delete().eq('id', id).select('id, photo_path'),
        );
        const path = answer.data?.[0].photo_path;
        if (path) await photos.discard(client, path);
        return answer;
      },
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
