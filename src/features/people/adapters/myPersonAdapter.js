/**
 * The signed-in member's own person (odd/tasks/business-model-d3-people S3, S11): read it, change
 * the phone, grant or withdraw the marketing consent. The name and email of an account's person
 * are the account's own (session and profile), so they are not read here.
 *
 * Reading goes through RLS: a member sees only their own `people` row, but an admin sees every
 * row, so `get` always filters on the account. Codes: 42501 FORBIDDEN (not signed in);
 * 22023 INVALID (a bad phone); P0002 NOT_FOUND (the account has no person).
 */
import { RESULT_CODES, fail } from '../../../shared/backend/resultCodes';
import { createRequestRunner } from '../../../shared/backend/requestRunner';

const COLUMNS = 'id, phone, dni, marketing_granted_at, marketing_granted_by, marketing_withdrawn_at';

const toMine = (r) => ({
  id: r.id,
  phone: r.phone,
  dni: r.dni,
  marketingGrantedAt: r.marketing_granted_at,
  marketingGrantedBy: r.marketing_granted_by,
  marketingWithdrawnAt: r.marketing_withdrawn_at,
  marketingGranted: Boolean(r.marketing_granted_at) && !r.marketing_withdrawn_at,
});

export function createMyPersonAdapter(getClient) {
  const run = createRequestRunner(getClient);
  const done = () => null;

  return {
    /** The person of the account `userId`, or null when it has none yet. */
    get: (userId) => run(
      (client) => client.from('people').select(COLUMNS).eq('profile_id', userId).maybeSingle(),
      (row) => (row ? toMine(row) : null),
    ),

    /** A blank phone removes it. */
    setPhone: (phone) => run((client) => client.rpc('set_my_phone', { p_phone: phone }), done),

    /** true grants, false withdraws. */
    setMarketing: async (granted) => {
      if (typeof granted !== 'boolean') return fail(RESULT_CODES.INVALID);
      return run((client) => client.rpc('set_my_marketing', { p_granted: granted }), done);
    },
  };
}

export default createMyPersonAdapter;
