import { createMySubscriptionsAdapter } from './mySubscriptionsAdapter';
import fakeClient, { withCode } from './fakeClient.testutil';

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createMySubscriptionsAdapter(async () => fake.client), ...fake };
};

const ROW = {
  id: 's-1',
  person_id: 'p-1',
  origin: 'package',
  package_id: 'k-1',
  source: 'web',
  status: 'pending',
  amount: '300.00',
  created_at: '2026-12-02T10:00:00+00:00',
  decided_at: null,
  rejection_reason: null,
  expires_at: '2027-01-31T05:00:00+00:00',
  packages: { name: 'Salsa + Bachata' },
  subscription_plans: [
    {
      id: 'l-1', course_id: 'c-1', cycle_id: 'y-1', first_class: null, class_count: null,
    },
  ],
  subscription_payments: [
    {
      id: 'm-2', amount: '50.00', method: 'qr', paid_on: '2026-12-05',
    },
    {
      id: 'm-1', amount: '100', method: 'cash', paid_on: '2026-12-03',
    },
  ],
};

describe('createMySubscriptionsAdapter', () => {
  describe('list', () => {
    it('reads the person\'s subscriptions with plans and payments, newest first, filtered on the person', async () => {
      const { adapter, statements } = adapterWith([{ data: [ROW], error: null }]);
      const result = await adapter.list('p-1');
      expect(result).toEqual({
        ok: true,
        data: [{
          id: 's-1',
          personId: 'p-1',
          origin: 'package',
          packageId: 'k-1',
          packageName: 'Salsa + Bachata',
          source: 'web',
          status: 'pending',
          amount: 300,
          createdAt: '2026-12-02T10:00:00+00:00',
          decidedAt: null,
          rejectionReason: null,
          expiresAt: '2027-01-31T05:00:00+00:00',
          plans: [{
            id: 'l-1', courseId: 'c-1', cycleId: 'y-1', firstClass: null, classCount: null,
          }],
          payments: [
            {
              id: 'm-1', amount: 100, method: 'cash', paidOn: '2026-12-03',
            },
            {
              id: 'm-2', amount: 50, method: 'qr', paidOn: '2026-12-05',
            },
          ],
        }],
      });
      const [statement] = statements;
      expect(statement.table).toBe('subscriptions');
      expect(statement.calls).toContainEqual(['eq', 'person_id', 'p-1']);
      expect(statement.calls).toContainEqual(['order', 'created_at', { ascending: false }]);
      expect(statement.calls.find(([m]) => m === 'select')[1])
        .not.toMatch(/decided_by|recorded_by/);
    });

    it('maps a course subscription without a package or plans of a deleted cycle', async () => {
      const row = {
        ...ROW, packages: null, package_id: null, origin: 'course', subscription_payments: null,
      };
      const { adapter } = adapterWith([{ data: [row], error: null }]);
      const [sub] = (await adapter.list('p-1')).data;
      expect(sub.packageName).toBeNull();
      expect(sub.payments).toEqual([]);
    });

    it('answers a failure code, never the error', async () => {
      const { adapter } = adapterWith([withCode('42501')]);
      expect(await adapter.list('p-1')).toEqual({ ok: false, code: 'FORBIDDEN' });
    });
  });

  describe('listPackages', () => {
    it('reads the packages with their course ids, by name', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 'k-1', name: 'Salsa + Bachata', monthly_price: '300.00', package_courses: [{ course_id: 'c-1' }, { course_id: 'c-2' }],
        }],
        error: null,
      }]);
      expect(await adapter.listPackages()).toEqual({
        ok: true,
        data: [{
          id: 'k-1', name: 'Salsa + Bachata', monthlyPrice: 300, courseIds: ['c-1', 'c-2'],
        }],
      });
      expect(statements[0].table).toBe('packages');
      expect(statements[0].calls).toContainEqual(['order', 'name']);
    });
  });

  describe('requests', () => {
    it('asks for a course with request_course_subscription and returns the new id', async () => {
      const { adapter, statements } = adapterWith([{ data: 's-9', error: null }]);
      expect(await adapter.requestCourse('c-1')).toEqual({ ok: true, data: { id: 's-9' } });
      expect(statements[0]).toEqual({ rpc: 'request_course_subscription', args: { p_course_id: 'c-1' } });
    });

    it('asks for a package with request_package_subscription and returns the new id', async () => {
      const { adapter, statements } = adapterWith([{ data: 's-8', error: null }]);
      expect(await adapter.requestPackage('k-1')).toEqual({ ok: true, data: { id: 's-8' } });
      expect(statements[0]).toEqual({ rpc: 'request_package_subscription', args: { p_package_id: 'k-1' } });
    });

    it.each([
      ['42501', 'FORBIDDEN'],
      ['P0002', 'NOT_FOUND'],
      ['23505', 'DUPLICATE'],
      ['23514', 'INVALID'],
    ])('maps %s to %s for both requests', async (code, expected) => {
      const { adapter } = adapterWith([withCode(code), withCode(code)]);
      expect(await adapter.requestCourse('c-1')).toEqual({ ok: false, code: expected });
      expect(await adapter.requestPackage('k-1')).toEqual({ ok: false, code: expected });
    });
  });

  describe('cancel', () => {
    it('cancels with cancel_my_subscription and answers null', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.cancel('s-1')).toEqual({ ok: true, data: null });
      expect(statements[0]).toEqual({ rpc: 'cancel_my_subscription', args: { p_id: 's-1' } });
    });

    it('tells an expired request (EXPIRED) from one that is not pending (INVALID) and one that is not hers (NOT_FOUND)', async () => {
      const { adapter } = adapterWith([
        withCode('23514', 'the request expired: its cycle is over'),
        withCode('23514', 'only a pending request can be cancelled'),
        withCode('P0002'),
      ]);
      expect(await adapter.cancel('s-1')).toEqual({ ok: false, code: 'EXPIRED' });
      expect(await adapter.cancel('s-1')).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.cancel('s-2')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });
});
