/**
 * The administrator's door to the `genres` table (S2). Only an admin can write
 * (RLS); the database stays the authority, so a refusal comes back as a result
 * code and nothing of the error. The screen checks duplicates and references
 * against the loaded catalog before calling.
 *
 * `createGenresAdminAdapter(getClient)` takes the lazy client getter; every
 * method resolves to a result and never throws. A genre goes in as camelCase.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from './requireRows';

const editable = (genre) => ({
  name: genre.name,
  kind: genre.kind,
  description: genre.description,
  accent_color: genre.accentColor,
  position: genre.position,
});

export function createGenresAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  return {
    create: (genre) => run(
      (client) => client.from('genres').insert({ id: genre.id, ...editable(genre) }),
      done,
    ),
    // The id is the key and is never changed.
    update: (genre) => run(
      async (client) => requireRows(
        await client.from('genres').update(editable(genre)).eq('id', genre.id).select('id'),
      ),
      done,
    ),
    remove: (id) => run(
      async (client) => requireRows(await client.from('genres').delete().eq('id', id).select('id')),
      done,
    ),
  };
}

export default createGenresAdminAdapter;
