/**
 * The administrator's door to the `holidays` table (S7). Only an admin can
 * write (RLS). Every method resolves to a result and never throws; a failure
 * carries a result code and nothing of the error.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';

export function createHolidaysAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  return {
    add: ({ day, name }) => run((client) => client.from('holidays').insert({ day, name }), done),
    // The day is the key and is never changed.
    rename: (day, name) => run((client) => client.from('holidays').update({ name }).eq('day', day), done),
    remove: (day) => run((client) => client.from('holidays').delete().eq('day', day), done),
  };
}

export default createHolidaysAdminAdapter;
