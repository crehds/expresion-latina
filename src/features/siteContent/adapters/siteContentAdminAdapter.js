/**
 * The administrator's door to the site's own content (odd/tasks/site-content-db
 * S5): the studio's data. Only an admin can write it (RLS); the database stays
 * the authority. Every method resolves to a result and never throws; a failure
 * carries a result code and nothing of the error.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from '../../catalog/adapters/requireRows';

export function createSiteContentAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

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
  };
}

export default createSiteContentAdminAdapter;
