/**
 * The administrator's door to the site's own content (odd/tasks/site-content-db
 * S5): the studio's data, the videos and the reviews. Only an admin can write them
 * (RLS); the database stays the authority. Every method resolves to a result and
 * never throws; a failure carries a result code and nothing of the error.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from '../../catalog/adapters/requireRows';

// A video that is a file of the site has no `youtubeId`; which file it is stays
// out, because the API may not write it.
const videoRow = (video) => ({
  title: video.title,
  youtube_id: video.youtubeId,
  genre_id: video.genreId,
  teacher_id: video.teacherId,
  position: video.position,
});

const reviewRow = (review) => ({
  author: review.author,
  body: review.text,
  source: review.source,
  source_url: review.sourceUrl,
  position: review.position,
});

export function createSiteContentAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  const listOf = (table, toRow) => ({
    create: (item) => run((client) => client.from(table).insert(toRow(item)), done),
    update: (id, item) => run(
      async (client) => requireRows(await client.from(table).update(toRow(item)).eq('id', id).select('id')),
      done,
    ),
    remove: (id) => run(
      async (client) => requireRows(await client.from(table).delete().eq('id', id).select('id')),
      done,
    ),
  });

  return {
    // The table holds one row, whose id is `true`.
    updateStudio: (studio) => run(
      async (client) => requireRows(await client.from('studio').update({
        name: studio.name,
        address: studio.address,
        city: studio.city,
        country: studio.country,
        whatsapp: studio.whatsapp,
        email: studio.email,
        facebook_url: studio.facebookUrl,
        instagram_url: studio.instagramUrl,
        map_embed_url: studio.mapEmbedUrl,
      }).eq('id', true).select('id')),
      done,
    ),
    videos: listOf('videos', videoRow),
    reviews: listOf('reviews', reviewRow),
  };
}

export default createSiteContentAdminAdapter;
