import { createPeopleAdminAdapter } from './peopleAdminAdapter';

// A stand-in for the client: every rpc is logged as { rpc, args }, and a table read as
// { from, select, in }; each resolves to the next programmed answer, or an empty success.
function fakeClient(answers = []) {
  const statements = [];
  const queue = [...answers];
  const next = async () => (queue.length ? queue.shift() : { data: null, error: null });
  const client = {
    rpc: async (name, args) => {
      statements.push({ rpc: name, args });
      return next();
    },
    from: (table) => ({
      select: (columns) => ({
        in: async (column, values) => {
          statements.push({ from: table, select: columns, in: [column, values] });
          return next();
        },
      }),
    }),
  };
  return { client, statements };
}

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createPeopleAdminAdapter(async () => fake.client), ...fake };
};

const withCode = (code) => ({ data: null, error: { code, message: 'x' } });

const ROW = {
  id: 'p-1',
  account_id: null,
  full_name: 'Ana Pérez',
  first_name: 'Ana',
  last_name: 'Pérez',
  email: 'ana@example.com',
  phone: '+51987654321',
  dni: '12345678',
  marketing_granted_at: '2026-12-01T10:00:00+00:00',
  marketing_granted_by: 'admin',
  marketing_withdrawn_at: null,
  paid_until: null,
  is_active: false,
  has_match: true,
};
const PERSON = {
  id: 'p-1',
  accountId: null,
  fullName: 'Ana Pérez',
  firstName: 'Ana',
  lastName: 'Pérez',
  email: 'ana@example.com',
  phone: '+51987654321',
  dni: '12345678',
  marketingGrantedAt: '2026-12-01T10:00:00+00:00',
  marketingGrantedBy: 'admin',
  marketingWithdrawnAt: null,
  marketingGranted: true,
  paidUntil: null,
  isActive: false,
  hasMatch: true,
  possibleDuplicate: false,
};

describe('createPeopleAdminAdapter', () => {
  describe('search', () => {
    it('calls admin_search_people with the query and the default page and maps rows to camelCase', async () => {
      const { adapter, statements } = adapterWith([{ data: [ROW], error: null }]);
      expect(await adapter.search('ana')).toEqual({ ok: true, data: [PERSON] });
      expect(statements).toEqual([{ rpc: 'admin_search_people', args: { q: 'ana', lim: 50 } }]);
    });

    it('lists everyone for a missing query, takes a limit, and a withdrawn consent is not granted', async () => {
      const withdrawn = { ...ROW, marketing_withdrawn_at: '2026-12-02T10:00:00+00:00' };
      const { adapter, statements } = adapterWith([{ data: [withdrawn], error: null }]);
      const result = await adapter.search(undefined, 10);
      expect(result.data[0].marketingGranted).toBe(false);
      expect(statements[0].args).toEqual({ q: '', lim: 10 });
    });

    it('answers FORBIDDEN for a caller who is not an admin and INVALID for a limit outside 1..200', async () => {
      const { adapter } = adapterWith([withCode('42501'), withCode('22023')]);
      expect(await adapter.search('')).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(await adapter.search('', 500)).toEqual({ ok: false, code: 'INVALID' });
    });
  });

  describe('personIdsOf', () => {
    it('reads the people of the given accounts, however many the directory holds', async () => {
      const { adapter, statements } = adapterWith([
        { data: [{ id: 'p-1', profile_id: 'a-1' }, { id: 'p-2', profile_id: 'a-2' }], error: null },
      ]);

      expect(await adapter.personIdsOf(['a-1', 'a-2', 'a-3'])).toEqual({
        ok: true, data: [{ id: 'p-1', accountId: 'a-1' }, { id: 'p-2', accountId: 'a-2' }],
      });
      expect(statements).toEqual([
        { from: 'people', select: 'id, profile_id', in: ['profile_id', ['a-1', 'a-2', 'a-3']] },
      ]);
    });

    it('turns a refusal into its code', async () => {
      const { adapter } = adapterWith([withCode('42501')]);
      expect(await adapter.personIdsOf(['a-1'])).toEqual({ ok: false, code: 'FORBIDDEN' });
    });
  });

  describe('get', () => {
    it('calls admin_get_person and returns the one person; no row is NOT_FOUND', async () => {
      const { adapter, statements } = adapterWith([
        { data: [ROW], error: null }, { data: [], error: null }, withCode('42501'),
      ]);
      expect(await adapter.get('p-1')).toEqual({ ok: true, data: PERSON });
      expect(statements[0]).toEqual({ rpc: 'admin_get_person', args: { p_id: 'p-1' } });
      expect(await adapter.get('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.get('x')).toEqual({ ok: false, code: 'FORBIDDEN' });
    });
  });

  describe('findDuplicates', () => {
    it('calls admin_find_duplicate_people and maps the matches', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 'p-2', account_id: 'a-1', full_name: 'Ana', email_matches: true, phone_matches: false,
        }],
        error: null,
      }]);
      expect(await adapter.findDuplicates({ email: 'ana@example.com', phone: '987654321', excludeId: 'p-1' })).toEqual({
        ok: true,
        data: [{
          id: 'p-2', accountId: 'a-1', fullName: 'Ana', emailMatches: true, phoneMatches: false,
        }],
      });
      expect(statements[0]).toEqual({
        rpc: 'admin_find_duplicate_people',
        args: { p_email: 'ana@example.com', p_phone: '987654321', p_exclude: 'p-1' },
      });
    });

    it('sends null for what is not given and INVALID for an invalid email or phone', async () => {
      const { adapter, statements } = adapterWith([{ data: [], error: null }, withCode('22023')]);
      expect(await adapter.findDuplicates({ email: 'a@b.pe' })).toEqual({ ok: true, data: [] });
      expect(statements[0].args).toEqual({ p_email: 'a@b.pe', p_phone: null, p_exclude: null });
      expect(await adapter.findDuplicates({ phone: 'x' })).toEqual({ ok: false, code: 'INVALID' });
    });
  });

  describe('save', () => {
    it('registers a person (no id) and returns its id; a missing marketing value goes as null (leave as is)', async () => {
      const { adapter, statements } = adapterWith([{ data: 'p-9', error: null }]);
      const result = await adapter.save({ firstName: 'Ana', lastName: 'Pérez' });
      expect(result).toEqual({ ok: true, data: { id: 'p-9' } });
      expect(statements[0]).toEqual({
        rpc: 'admin_save_person',
        args: {
          p_id: null,
          p_first_name: 'Ana',
          p_last_name: 'Pérez',
          p_phone: null,
          p_dni: null,
          p_email: null,
          p_marketing: null,
        },
      });
    });

    it('edits a person with every field, and passes a true or false marketing value through', async () => {
      const { adapter, statements } = adapterWith([{ data: 'p-1', error: null }, { data: 'p-1', error: null }]);
      const fields = {
        id: 'p-1', firstName: 'Ana', lastName: 'P', phone: '987654321', dni: '12345678', email: 'a@b.pe',
      };
      await adapter.save({ ...fields, marketing: false });
      await adapter.save({ ...fields, marketing: true });
      expect(statements.map((s) => s.args.p_marketing)).toEqual([false, true]);
      expect(statements[0].args).toMatchObject({
        p_id: 'p-1', p_phone: '987654321', p_dni: '12345678', p_email: 'a@b.pe',
      });
    });

    it('maps the refusals: FORBIDDEN, INVALID, NOT_FOUND', async () => {
      const { adapter } = adapterWith([withCode('42501'), withCode('22023'), withCode('P0002')]);
      expect(await adapter.save({})).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(await adapter.save({})).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.save({ id: 'gone' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('possible duplicate', () => {
    it('reads the flag of a guest in the search and in one person', async () => {
      const { adapter } = adapterWith([
        { data: [{ ...ROW, possible_duplicate: true }], error: null },
        { data: [{ ...ROW, possible_duplicate: true }], error: null },
      ]);
      expect((await adapter.search('ana')).data[0].possibleDuplicate).toBe(true);
      expect((await adapter.get('p-1')).data.possibleDuplicate).toBe(true);
    });
  });

  describe('merge', () => {
    it('calls admin_merge_people with the person to keep and the one to drop, and returns the survivor', async () => {
      const { adapter, statements } = adapterWith([{ data: 'p-2', error: null }]);
      expect(await adapter.merge({ keepId: 'p-2', dropId: 'p-1' })).toEqual({ ok: true, data: { id: 'p-2' } });
      expect(statements).toEqual([{ rpc: 'admin_merge_people', args: { p_keep: 'p-2', p_drop: 'p-1' } }]);
    });

    it('maps the refusals: INVALID (two accounts), DUPLICATE (a live sign-up on both), NOT_FOUND, FORBIDDEN', async () => {
      const { adapter } = adapterWith([withCode('23514'), withCode('23505'), withCode('P0002'), withCode('42501')]);
      const args = { keepId: 'a', dropId: 'b' };
      expect(await adapter.merge(args)).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.merge(args)).toEqual({ ok: false, code: 'DUPLICATE' });
      expect(await adapter.merge(args)).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.merge(args)).toEqual({ ok: false, code: 'FORBIDDEN' });
    });
  });

  describe('remove', () => {
    it('calls admin_delete_person and answers null; P0002 is NOT_FOUND', async () => {
      const { adapter, statements } = adapterWith([{ data: null, error: null }, withCode('P0002'), withCode('42501')]);
      expect(await adapter.remove('p-1')).toEqual({ ok: true, data: null });
      expect(statements[0]).toEqual({ rpc: 'admin_delete_person', args: { p_id: 'p-1' } });
      expect(await adapter.remove('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.remove('x')).toEqual({ ok: false, code: 'FORBIDDEN' });
    });
  });

  describe('matches and link', () => {
    it('lists the possible matches, all or those of one person', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          person_id: 'p-1',
          person_full_name: 'Ana P',
          account_person_id: 'p-2',
          account_id: 'a-1',
          account_full_name: 'Ana Pérez',
          email: 'ana@example.com',
        }],
        error: null,
      }, { data: [], error: null }]);
      expect(await adapter.listMatches()).toEqual({
        ok: true,
        data: [{
          personId: 'p-1',
          personFullName: 'Ana P',
          accountPersonId: 'p-2',
          accountId: 'a-1',
          accountFullName: 'Ana Pérez',
          email: 'ana@example.com',
        }],
      });
      await adapter.listMatches('p-1');
      expect(statements.map((s) => s.args)).toEqual([{ p_id: null }, { p_id: 'p-1' }]);
      expect(statements[0].rpc).toBe('admin_list_person_matches');
    });

    it('links a registered person to an account\'s person and returns the kept person id', async () => {
      const { adapter, statements } = adapterWith([{ data: 'p-1', error: null }]);
      expect(await adapter.link({ personId: 'p-1', accountPersonId: 'p-2' })).toEqual({ ok: true, data: { id: 'p-1' } });
      expect(statements[0]).toEqual({
        rpc: 'admin_link_person', args: { p_person_id: 'p-1', p_account_person_id: 'p-2' },
      });
    });

    it('maps the link refusals: NOT_FOUND, DUPLICATE (already has an account), INVALID (no longer a match), OVERLAP (a live sign-up on both)', async () => {
      const { adapter } = adapterWith([
        withCode('P0002'), withCode('23505'), withCode('23514'), withCode('42501'), withCode('23P01'),
      ]);
      const args = { personId: 'a', accountPersonId: 'b' };
      expect(await adapter.link(args)).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.link(args)).toEqual({ ok: false, code: 'DUPLICATE' });
      expect(await adapter.link(args)).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.link(args)).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(await adapter.link(args)).toEqual({ ok: false, code: 'OVERLAP' });
    });
  });

  it('never throws: a client that cannot load is a failure result', async () => {
    const adapter = createPeopleAdminAdapter(async () => { throw new TypeError('Failed to fetch'); });
    expect(await adapter.search('')).toEqual({ ok: false, code: 'NETWORK' });
  });
});
