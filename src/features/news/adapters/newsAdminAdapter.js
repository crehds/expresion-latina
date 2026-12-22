/**
 * The administrator's door to Novedades (odd/tasks/news-admin S2 S3 S5): the
 * `news` table and the images of the `news` bucket. Only an admin can write
 * either (RLS and the storage policies). Every method resolves to a result and
 * never throws; a failure carries a result code and nothing of the error.
 * A poster is an image and a row: see the order of the two writes in
 * src/shared/backend/imageBucket.js.
 */
import createImageBucket from '../../../shared/backend/imageBucket';
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from '../../catalog/adapters/requireRows';
import { NEWS_BUCKET, NEWS_COLUMNS, toNews } from './newsAdapter';

const images = createImageBucket(NEWS_BUCKET);

const toRow = ({ description, showFrom, showUntil }) => ({
  description,
  show_from: showFrom,
  show_until: showUntil || null,
});

export function createNewsAdminAdapter(getClient, imageUrl) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  return {
    list: () => run(
      (client) => client.from('news').select(NEWS_COLUMNS).order('show_from', { ascending: false }),
      (rows) => rows.map((row) => toNews(row, imageUrl)),
    ),

    create: ({ file, ...fields }) => run((client) => images.uploadFor(client, file, (path) => (
      client.from('news').insert({ image_path: path, ...toRow(fields) }).select('id')
    )), done),

    // `news` is the poster as listed; a `file` replaces its image.
    update: (news, { file = null, ...fields }) => run(async (client) => {
      const write = async (values) => requireRows(
        await client.from('news').update(values).eq('id', news.id).select('id'),
      );
      if (!file) return write(toRow(fields));
      return images.uploadFor(client, file, async (path) => {
        const answer = await write({ ...toRow(fields), image_path: path });
        if (!answer.error) await images.discard(client, news.imagePath);
        return answer;
      });
    }, done),

    remove: (news) => run(async (client) => {
      const answer = requireRows(await client.from('news').delete().eq('id', news.id).select('id'));
      if (!answer.error) await images.discard(client, news.imagePath);
      return answer;
    }, done),
  };
}

export default createNewsAdminAdapter;
