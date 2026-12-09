/**
 * The administrator's door to the people directory (odd/tasks/business-model-d3-people
 * S2, S3, S12):
 * one method per admin function of the database. The database is the authority: it refuses anyone
 * who is not an admin (FORBIDDEN). Every method resolves to a result and never throws; a failure
 * carries a code and nothing of the error. Rows come out as camelCase.
 *
 * Codes: 42501 FORBIDDEN; 22023 INVALID (a name, DNI, phone, email or limit); P0002 NOT_FOUND;
 * 23505 DUPLICATE (the registered person already has an account; on a merge, a live sign-up on
 * both people); 23514 INVALID (no longer a match; on a merge, two people with accounts);
 * 23P01 OVERLAP (on a link, a live sign-up on both people to one single class or cycle).
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from '../../catalog/adapters/requireRows';

/** The page size `admin_search_people` takes by default (1..200). */
export const PEOPLE_SEARCH_LIMIT = 50;

const toPerson = (r) => ({
  id: r.id,
  accountId: r.account_id,
  fullName: r.full_name,
  firstName: r.first_name,
  lastName: r.last_name,
  email: r.email,
  phone: r.phone,
  dni: r.dni,
  marketingGrantedAt: r.marketing_granted_at,
  marketingGrantedBy: r.marketing_granted_by,
  marketingWithdrawnAt: r.marketing_withdrawn_at,
  marketingGranted: Boolean(r.marketing_granted_at) && !r.marketing_withdrawn_at,
  paidUntil: r.paid_until,
  isActive: r.is_active,
  hasMatch: Boolean(r.has_match),
  possibleDuplicate: Boolean(r.possible_duplicate),
});

const list = (rows, map) => (rows ?? []).map(map);
const id = (answer) => ({ id: answer });

export function createPeopleAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);

  return {
    /** The directory (accounts and people without one) by name or email; no query lists all. */
    search: (query, limit = PEOPLE_SEARCH_LIMIT) => run(
      (client) => client.rpc('admin_search_people', {
        q: typeof query === 'string' ? query : '',
        lim: limit,
      }),
      (rows) => list(rows, toPerson),
    ),

    /**
     * The people of the given accounts, `{ id, accountId }`, read from the table: its policy lets
     * an admin see every row, and an account with no person is left out.
     */
    personIdsOf: (accountIds) => run(
      (client) => client.from('people').select('id, profile_id').in('profile_id', accountIds),
      (rows) => list(rows, (r) => ({ id: r.id, accountId: r.profile_id })),
    ),

    /** One person; NOT_FOUND when nobody has that id. */
    get: (personId) => run(
      async (client) => requireRows(await client.rpc('admin_get_person', { p_id: personId })),
      (rows) => toPerson(rows[0]),
    ),

    /** People sharing a normalized email or phone: `{ id, accountId, fullName, emailMatches,
     * phoneMatches }`. */
    findDuplicates: ({ email, phone, excludeId } = {}) => run(
      (client) => client.rpc('admin_find_duplicate_people', {
        p_email: email ?? null,
        p_phone: phone ?? null,
        p_exclude: excludeId ?? null,
      }),
      (rows) => list(rows, (r) => ({
        id: r.id,
        accountId: r.account_id,
        fullName: r.full_name,
        emailMatches: r.email_matches,
        phoneMatches: r.phone_matches,
      })),
    ),

    /**
     * Registers (no `id`) or edits a person. `marketing` true grants, false withdraws, and anything
     * else leaves the consent as it is (null). An account's person takes only phone, DNI and
     * marketing.
     * Returns `{ id }`.
     */
    save: ({
      id: personId, firstName, lastName, phone, dni, email, marketing,
    }) => run(
      (client) => client.rpc('admin_save_person', {
        p_id: personId ?? null,
        p_first_name: firstName ?? null,
        p_last_name: lastName ?? null,
        p_phone: phone ?? null,
        p_dni: dni ?? null,
        p_email: email ?? null,
        p_marketing: typeof marketing === 'boolean' ? marketing : null,
      }),
      id,
    ),

    /** Deletes a person without an account (their payments stay, anonymized). */
    remove: (personId) => run(
      (client) => client.rpc('admin_delete_person', { p_id: personId }),
      () => null,
    ),

    /** Possible account matches ("Posible coincidencia: vincular"); with an id, that person's. */
    listMatches: (personId) => run(
      (client) => client.rpc('admin_list_person_matches', { p_id: personId ?? null }),
      (rows) => list(rows, (r) => ({
        personId: r.person_id,
        personFullName: r.person_full_name,
        accountPersonId: r.account_person_id,
        accountId: r.account_id,
        accountFullName: r.account_full_name,
        email: r.email,
      })),
    ),

    /**
     * Joins two people into one: the account side survives whichever is passed as `keepId`
     * (admin_merge_people). Returns `{ id }` of the survivor.
     */
    merge: ({ keepId, dropId }) => run(
      (client) => client.rpc('admin_merge_people', { p_keep: keepId, p_drop: dropId }),
      id,
    ),

    /** Links a registered person to an account's person; returns `{ id }` of the kept person. */
    link: ({ personId, accountPersonId }) => run(
      (client) => client.rpc('admin_link_person', {
        p_person_id: personId, p_account_person_id: accountPersonId,
      }),
      id,
    ),
  };
}

export default createPeopleAdminAdapter;
