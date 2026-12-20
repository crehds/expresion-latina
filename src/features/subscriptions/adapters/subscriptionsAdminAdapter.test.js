import { createSubscriptionsAdminAdapter } from './subscriptionsAdminAdapter';
import { lockDetail } from './subscriptionRows';
import fakeClient, { withCode } from './fakeClient.testutil';

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createSubscriptionsAdminAdapter(async () => fake.client), ...fake };
};

const PAYMENT = { amount: 160, method: 'cash', paidOn: '2026-12-02' };
const PAYMENT_ARGS = { p_payment_amount: 160, p_payment_method: 'cash', p_paid_on: '2026-12-02' };

describe('createSubscriptionsAdminAdapter', () => {
  describe('packages', () => {
    it('reads the packages', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 'k-1', name: 'P', monthly_price: 300, package_courses: [{ course_id: 'c-1' }],
        }],
        error: null,
      }]);
      expect(await adapter.listPackages()).toEqual({
        ok: true,
        data: [{
          id: 'k-1', name: 'P', monthlyPrice: 300, courseIds: ['c-1'],
        }],
      });
      expect(statements[0].table).toBe('packages');
    });

    it('creates a package (no id) and edits one, returning its id', async () => {
      const { adapter, statements } = adapterWith([{ data: 'k-1', error: null }, { data: 'k-1', error: null }]);
      const fields = { name: 'Salsa + Bachata', monthlyPrice: 300, courseIds: ['c-1', 'c-2'] };
      expect(await adapter.savePackage(fields)).toEqual({ ok: true, data: { id: 'k-1' } });
      await adapter.savePackage({ ...fields, id: 'k-1' });
      expect(statements.map((s) => s.args)).toEqual([
        {
          p_id: null, p_name: 'Salsa + Bachata', p_monthly_price: 300, p_course_ids: ['c-1', 'c-2'],
        },
        {
          p_id: 'k-1', p_name: 'Salsa + Bachata', p_monthly_price: 300, p_course_ids: ['c-1', 'c-2'],
        },
      ]);
      expect(statements[0].rpc).toBe('admin_save_package');
    });

    it('maps the save refusals: INVALID (name, price, fewer than two courses, an unknown course), NOT_FOUND, FORBIDDEN', async () => {
      const { adapter } = adapterWith([withCode('22023'), withCode('23503'), withCode('P0002'), withCode('42501')]);
      expect(await adapter.savePackage({})).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.savePackage({})).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.savePackage({ id: 'gone' })).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.savePackage({})).toEqual({ ok: false, code: 'FORBIDDEN' });
    });

    it('deletes a package; IN_USE when it has subscriptions, NOT_FOUND for a stale id', async () => {
      const { adapter, statements } = adapterWith([{ data: null, error: null }, withCode('23503'), withCode('P0002')]);
      expect(await adapter.deletePackage('k-1')).toEqual({ ok: true, data: null });
      expect(statements[0]).toEqual({ rpc: 'admin_delete_package', args: { p_id: 'k-1' } });
      expect(await adapter.deletePackage('k-1')).toEqual({ ok: false, code: 'IN_USE' });
      expect(await adapter.deletePackage('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });

    it('carries the counts of a lock refusal as detail, and only the counts', async () => {
      const detail = JSON.stringify({ subscriptions: 2, secret: 'x', packages: 'many' });
      const { adapter } = adapterWith([withCode('23503', 'the course has 2 subscriptions', detail)]);
      expect(await adapter.deletePackage('k-1')).toEqual({
        ok: false, code: 'IN_USE', detail: { subscriptions: 2 },
      });
    });
  });

  describe('create', () => {
    it('sends the plans as { cycle_id, first_class, class_count } and the payment, and returns the id', async () => {
      const { adapter, statements } = adapterWith([{ data: 's-1', error: null }]);
      const result = await adapter.create({
        personId: 'p-1',
        origin: 'course',
        plans: [{ cycleId: 'y-1' }, { cycleId: 'y-2', firstClass: '2026-12-02', classCount: 4 }],
        payment: PAYMENT,
      });
      expect(result).toEqual({ ok: true, data: { id: 's-1' } });
      expect(statements[0]).toEqual({
        rpc: 'admin_create_subscription',
        args: {
          p_person_id: 'p-1',
          p_origin: 'course',
          p_package_id: null,
          p_plans: [
            { cycle_id: 'y-1', first_class: null, class_count: null },
            { cycle_id: 'y-2', first_class: '2026-12-02', class_count: 4 },
          ],
          p_amount: null,
          ...PAYMENT_ARGS,
        },
      });
    });

    it('sends a package id, an agreed amount and no payment as nulls', async () => {
      const { adapter, statements } = adapterWith([{ data: 's-2', error: null }]);
      await adapter.create({
        personId: 'p-1', origin: 'package', packageId: 'k-1', plans: [], amount: 250,
      });
      expect(statements[0].args).toMatchObject({
        p_package_id: 'k-1',
        p_amount: 250,
        p_payment_amount: null,
        p_payment_method: null,
        p_paid_on: null,
      });
    });

    it('maps INVALID (22023, 23514, 22P02), NOT_FOUND, DUPLICATE (two plans of a course) and FORBIDDEN', async () => {
      const { adapter } = adapterWith([
        withCode('22023'), withCode('23514', 'an open cycle cannot be sold'), withCode('22P02'),
        withCode('P0002'), withCode('23505'), withCode('42501'),
      ]);
      const args = { personId: 'p', origin: 'course', plans: [] };
      expect((await adapter.create(args)).code).toBe('INVALID');
      expect((await adapter.create(args)).code).toBe('INVALID');
      expect((await adapter.create(args)).code).toBe('INVALID');
      expect((await adapter.create(args)).code).toBe('NOT_FOUND');
      expect((await adapter.create(args)).code).toBe('DUPLICATE');
      expect((await adapter.create(args)).code).toBe('FORBIDDEN');
    });
  });

  describe('confirm', () => {
    it('confirms with the first payment and leaves amount and plans as requested (null)', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.confirm({ id: 's-1', payment: PAYMENT })).toEqual({ ok: true, data: null });
      expect(statements[0]).toEqual({
        rpc: 'admin_confirm_subscription',
        args: {
          p_id: 's-1', ...PAYMENT_ARGS, p_amount: null, p_plans: null,
        },
      });
    });

    it('sends no payment arguments (null) when there is no payment, with an amount of 0', async () => {
      const { adapter, statements } = adapterWith([]);
      await adapter.confirm({ id: 's-1', amount: 0 });
      expect(statements[0].args).toEqual({
        p_id: 's-1',
        p_payment_amount: null,
        p_payment_method: null,
        p_paid_on: null,
        p_amount: 0,
        p_plans: null,
      });
    });

    it('adjusts the plans and the amount agreed', async () => {
      const { adapter, statements } = adapterWith([]);
      await adapter.confirm({
        id: 's-1',
        payment: PAYMENT,
        amount: 90,
        plans: [{ cycleId: 'y-1', firstClass: '2026-12-02', classCount: 4 }],
      });
      expect(statements[0].args).toMatchObject({
        p_amount: 90,
        p_plans: [{ cycle_id: 'y-1', first_class: '2026-12-02', class_count: 4 }],
      });
    });

    it('answers EXPIRED for an expired request, INVALID for one not pending or a bad payment, NOT_FOUND, FORBIDDEN', async () => {
      const { adapter } = adapterWith([
        withCode('23514', 'the request expired: its cycle is over'),
        withCode('23514', 'only a pending request can be confirmed'),
        withCode('22023'), withCode('P0002'), withCode('42501'),
      ]);
      const args = { id: 's-1', payment: PAYMENT };
      expect((await adapter.confirm(args)).code).toBe('EXPIRED');
      expect((await adapter.confirm(args)).code).toBe('INVALID');
      expect((await adapter.confirm(args)).code).toBe('INVALID');
      expect((await adapter.confirm(args)).code).toBe('NOT_FOUND');
      expect((await adapter.confirm(args)).code).toBe('FORBIDDEN');
    });
  });

  describe('reject', () => {
    it('rejects with an optional reason (blank is null)', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.reject('s-1', 'No hay cupo')).toEqual({ ok: true, data: null });
      await adapter.reject('s-1', '');
      expect(statements).toEqual([
        { rpc: 'admin_reject_subscription', args: { p_id: 's-1', p_reason: 'No hay cupo' } },
        { rpc: 'admin_reject_subscription', args: { p_id: 's-1', p_reason: null } },
      ]);
    });

    it('answers EXPIRED, INVALID (not pending, a long reason) and NOT_FOUND', async () => {
      const { adapter } = adapterWith([
        withCode('23514', 'the request expired: its cycle is over'), withCode('23514'), withCode('22023'), withCode('P0002'),
      ]);
      expect((await adapter.reject('s')).code).toBe('EXPIRED');
      expect((await adapter.reject('s')).code).toBe('INVALID');
      expect((await adapter.reject('s')).code).toBe('INVALID');
      expect((await adapter.reject('s')).code).toBe('NOT_FOUND');
    });
  });

  describe('recordPayment', () => {
    it('records a payment and returns its id', async () => {
      const { adapter, statements } = adapterWith([{ data: 'm-1', error: null }]);
      expect(await adapter.recordPayment({ subscriptionId: 's-1', ...PAYMENT })).toEqual({
        ok: true, data: { id: 'm-1' },
      });
      expect(statements[0]).toEqual({
        rpc: 'admin_record_payment',
        args: {
          p_subscription_id: 's-1', p_amount: 160, p_method: 'cash', p_paid_on: '2026-12-02',
        },
      });
    });

    it('maps INVALID (not confirmed, a bad or future payment) and NOT_FOUND', async () => {
      const { adapter } = adapterWith([withCode('23514'), withCode('22023'), withCode('P0002')]);
      const args = { subscriptionId: 's', ...PAYMENT };
      expect((await adapter.recordPayment(args)).code).toBe('INVALID');
      expect((await adapter.recordPayment(args)).code).toBe('INVALID');
      expect((await adapter.recordPayment(args)).code).toBe('NOT_FOUND');
    });
  });

  describe('list and listDetails', () => {
    it('lists with the person and what was paid, filtered by status and person', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 's-1',
          person_id: 'p-1',
          person_full_name: 'Ana',
          origin: 'course',
          package_id: null,
          package_name: null,
          source: 'web',
          status: 'pending',
          amount: '160.00',
          paid_total: '0',
          created_at: '2026-12-02T10:00:00+00:00',
          decided_at: null,
          rejection_reason: null,
          single_class_name: null,
          single_class_day: null,
          single_class_starts_at: null,
          single_class_ends_at: null,
          possible_duplicate: false,
        }],
        error: null,
      }, { data: [], error: null }]);
      expect(await adapter.list({ status: 'pending', personId: 'p-1' })).toEqual({
        ok: true,
        data: [{
          id: 's-1',
          personId: 'p-1',
          personFullName: 'Ana',
          origin: 'course',
          packageId: null,
          packageName: null,
          source: 'web',
          status: 'pending',
          amount: 160,
          paidTotal: 0,
          createdAt: '2026-12-02T10:00:00+00:00',
          decidedAt: null,
          rejectionReason: null,
          singleClassName: null,
          singleClassDay: null,
          singleClassStartsAt: null,
          singleClassEndsAt: null,
          possibleDuplicate: false,
          hasAccount: false,
        }],
      });
      await adapter.list();
      expect(statements.map((s) => s.args)).toEqual([
        { p_status: 'pending', p_person_id: 'p-1' },
        { p_status: null, p_person_id: null },
      ]);
      expect(statements[0].rpc).toBe('admin_list_subscriptions');
    });

    it('reads the single class of a sign-up (name, day, times) and the possible-duplicate flag', async () => {
      const { adapter } = adapterWith([{
        data: [{
          id: 's-2',
          person_id: 'p-2',
          person_full_name: 'Ana Quispe',
          origin: 'single',
          status: 'pending',
          amount: '35.00',
          paid_total: '0',
          single_class_name: 'Taller de giros de salsa',
          single_class_day: '2026-12-12',
          single_class_starts_at: '19:00:00',
          single_class_ends_at: '21:00:00',
          possible_duplicate: true,
          has_account: false,
        }],
        error: null,
      }]);
      const [row] = (await adapter.list()).data;
      expect(row).toMatchObject({
        origin: 'single',
        singleClassName: 'Taller de giros de salsa',
        singleClassDay: '2026-12-12',
        singleClassStartsAt: '19:00:00',
        singleClassEndsAt: '21:00:00',
        possibleDuplicate: true,
        hasAccount: false,
      });
    });

    it('reads the subscriptions with plans, payments and expiry: all, or of one person', async () => {
      const NONE = { data: [], error: null };
      const { adapter, statements } = adapterWith([NONE, NONE]);
      expect(await adapter.listDetails()).toEqual({ ok: true, data: [] });
      await adapter.listDetails({ personId: 'p-1' });
      expect(statements[0].calls.map(([m]) => m)).not.toContain('eq');
      expect(statements[1].calls).toContainEqual(['eq', 'person_id', 'p-1']);
      expect(statements[0].calls.find(([m]) => m === 'select')[1]).toMatch(/expires_at/);
    });
  });

  describe('lock refusals (23503)', () => {
    it('lockDetail keeps the counts of a cycle, a course and a package lock', () => {
      const of = (obj) => lockDetail({ code: '23503', details: JSON.stringify(obj) });
      expect(of({ confirmed: 2, pending: 1 })).toEqual({ confirmed: 2, pending: 1 });
      expect(of({ subscriptions: 3 })).toEqual({ subscriptions: 3 });
      expect(of({ packages: 2 })).toEqual({ packages: 2 });
    });

    it('lockDetail is null without usable details or for another code', () => {
      expect(lockDetail({ code: '23503', details: null })).toBeNull();
      expect(lockDetail({ code: '23503', details: 'Key (id)=(x) is still referenced' })).toBeNull();
      expect(lockDetail({ code: '23505', details: '{"pending":1}' })).toBeNull();
      expect(lockDetail(null)).toBeNull();
    });

    it('a failure of a call that throws has no detail', async () => {
      const adapter = createSubscriptionsAdminAdapter(async () => { throw new TypeError('Failed to fetch'); });
      expect(await adapter.deletePackage('k-1')).toEqual({ ok: false, code: 'NETWORK' });
    });
  });
});
