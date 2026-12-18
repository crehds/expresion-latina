/**
 * The administrator's door to Novedades (odd/tasks/news-admin S2 S3 S5): the
 * `news` table and the images of the `news` bucket. Only an admin can write
 * either (RLS and the storage policies). Every method resolves to a result and
 * never throws; a failure carries a result code and nothing of the error.
 *
 * A poster is two writes, the image and the row, and neither undoes the other
 * by itself: the image goes first under a new name, and it is deleted again
 * when the database refused the row, so a failure never leaves the row pointing
 * at a missing image. When the answer was lost (a network failure or a server
 * error), the row may have been written: both images stay. Deleting an image
 * left behind is best effort: a stray file costs storage, never a broken poster.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import { RESULT_CODES, toResultCode } from '../../../shared/backend/resultCodes';
import requireRows from '../../catalog/adapters/requireRows';
import { NEWS_BUCKET, NEWS_COLUMNS, toNews } from './newsAdapter';

// The bucket takes these types only (20261218120000_news.sql).
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// The database answered and refused: nothing was written.
const refused = (error) => (
  ![RESULT_CODES.NETWORK, RESULT_CODES.UNKNOWN].includes(toResultCode(error))
);

const toRow = ({ description, showFrom, showUntil }) => ({
  description,
  show_from: showFrom,
  show_until: showUntil || null,
});

export function createNewsAdminAdapter(getClient, imageUrl) {
  const run = createRequestRunner(getClient);
  const done = () => null;
  const bucket = (client) => client.storage.from(NEWS_BUCKET);

  const upload = async (client, file) => {
    const path = `${crypto.randomUUID()}.${EXTENSIONS[file.type] ?? 'img'}`;
    const options = { contentType: file.type, upsert: false };
    const answer = await bucket(client).upload(path, file, options);
    return answer.error ? { error: answer.error } : { path };
  };

  const discard = async (client, path) => {
    try {
      await bucket(client).remove([path]);
    } catch {
      // Best effort: see the header.
    }
  };

  return {
    list: () => run(
      (client) => client.from('news').select(NEWS_COLUMNS).order('show_from', { ascending: false }),
      (rows) => rows.map((row) => toNews(row, imageUrl)),
    ),

    create: ({ file, ...fields }) => run(async (client) => {
      const uploaded = await upload(client, file);
      if (uploaded.error) return { data: null, error: uploaded.error };
      const answer = await client.from('news')
        .insert({ image_path: uploaded.path, ...toRow(fields) })
        .select('id');
      if (answer.error && refused(answer.error)) await discard(client, uploaded.path);
      return answer;
    }, done),

    // `news` is the poster as listed; a `file` replaces its image.
    update: (news, { file = null, ...fields }) => run(async (client) => {
      let newPath = null;
      if (file) {
        const uploaded = await upload(client, file);
        if (uploaded.error) return { data: null, error: uploaded.error };
        newPath = uploaded.path;
      }
      const values = newPath ? { ...toRow(fields), image_path: newPath } : toRow(fields);
      const answer = requireRows(await client.from('news').update(values).eq('id', news.id).select('id'));
      if (newPath && !answer.error) await discard(client, news.imagePath);
      if (newPath && answer.error && refused(answer.error)) await discard(client, newPath);
      return answer;
    }, done),

    remove: (news) => run(async (client) => {
      const answer = requireRows(await client.from('news').delete().eq('id', news.id).select('id'));
      if (!answer.error) await discard(client, news.imagePath);
      return answer;
    }, done),
  };
}

export default createNewsAdminAdapter;
