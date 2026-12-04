/**
 * The administrator's door to the `holidays` table (S7). Only an admin can
 * write (RLS). Every method resolves to a result and never throws; a failure
 * carries a result code and nothing of the error.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from './requireRows';

export function createHolidaysAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  return {
    add: ({ day, name }) => run((client) => client.from('holidays').insert({ day, name }), done),
    // The day is the key and is never changed.
    rename: (day, name) => run(
      async (client) => requireRows(await client.from('holidays').update({ name }).eq('day', day).select('day')),
      done,
    ),
    remove: (day) => run(
      async (client) => requireRows(await client.from('holidays').delete().eq('day', day).select('day')),
      done,
    ),
  };
}

export default createHolidaysAdminAdapter;
