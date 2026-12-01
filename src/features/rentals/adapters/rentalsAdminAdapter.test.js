import { createRentalsAdminAdapter } from './rentalsAdminAdapter';

// A stand-in for the chain supabase-js builds. Every statement is logged as
// { table, calls: [[method, ...args]] }; awaiting it resolves to the next
// programmed answer, or an empty success.
function fakeClient(answers = []) {
  const statements = [];
  const queue = [...answers];
  const client = {
    from(table) {
      const statement = { table, calls: [] };
      statements.push(statement);
      const builder = new Proxy({}, {
        get(_, method) {
          if (method === 'then') {
            const answer = queue.length ? queue.shift() : { data: null, error: null };
            return (resolve) => resolve(answer);
          }
          return (...args) => { statement.calls.push([method, ...args]); return builder; };
        },
      });
      return builder;
    },
  };
  return { client, statements };
}

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createRentalsAdminAdapter(async () => fake.client), ...fake };
};

const callOf = (statement, method) => statement.calls.find(([name]) => name === method);
const ROWS = { data: [{ id: 'x' }], error: null };
const NONE = { data: [], error: null };
const FAILED = { data: null, error: { code: '42501', message: 'x' } };
const withCode = (code) => ({ data: null, error: { code, message: 'x' } });

describe('createRentalsAdminAdapter', () => {
  describe('renters', () => {
    it('lists renters mapped to camelCase', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 'r-1', name: 'Ana', phone: '999', email: null, note: null,
        }],
        error: null,
      }]);
      expect(await adapter.listRenters()).toEqual({
        ok: true,
        data: [{
          id: 'r-1', name: 'Ana', phone: '999', email: null, note: null,
        }],
      });
      expect(statements[0].table).toBe('renters');
    });

    it('creates a renter and returns its id', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'r-9' }, error: null }]);
      const result = await adapter.createRenter({
        name: 'Ana', phone: '999', email: null, note: null,
      });
      expect(result).toEqual({ ok: true, data: { id: 'r-9' } });
      expect(callOf(statements[0], 'insert')[1]).toEqual({
        name: 'Ana', phone: '999', email: null, note: null,
      });
    });

    it('updates only the fields given and refuses a stale id with NOT_FOUND', async () => {
      const { adapter, statements } = adapterWith([ROWS, NONE]);
      expect(await adapter.updateRenter('r-1', { phone: '111' })).toEqual({ ok: true, data: null });
      expect(callOf(statements[0], 'update')[1]).toEqual({ phone: '111' });
      expect(callOf(statements[0], 'eq')).toEqual(['eq', 'id', 'r-1']);
      expect(await adapter.updateRenter('gone', { phone: '1' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    });

    it('removes a renter, NOT_FOUND for a stale id and IN_USE for a renter with rentals', async () => {
      const { adapter, statements } = adapterWith([ROWS, NONE, withCode('23503')]);
      expect(await adapter.removeRenter('r-1')).toEqual({ ok: true, data: null });
      expect(statements[0].calls.map(([m]) => m)).toContain('delete');
      expect(await adapter.removeRenter('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.removeRenter('busy')).toEqual({ ok: false, code: 'IN_USE' });
    });
  });

  describe('room rates', () => {
    const ROW = {
      id: 'q-1', room_id: 'sala-1', starts_at: '08:00:00', ends_at: '22:30:00', hourly_price: '25.00',
    };

    it('lists rates with times as HH:MM and the price as a number', async () => {
      const { adapter, statements } = adapterWith([{ data: [ROW], error: null }]);
      expect(await adapter.listRates()).toEqual({
        ok: true,
        data: [{
          id: 'q-1', roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 25,
        }],
      });
      expect(statements[0].table).toBe('room_rates');
    });

    it('creates, updates and removes a rate; overlapping ranges are OVERLAP', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'q-2' }, error: null }, ROWS, ROWS, withCode('23P01')]);
      const rate = {
        roomId: 'sala-1', startsAt: '08:00', endsAt: '12:00', hourlyPrice: 20,
      };
      expect(await adapter.createRate(rate)).toEqual({ ok: true, data: { id: 'q-2' } });
      expect(callOf(statements[0], 'insert')[1]).toEqual({
        room_id: 'sala-1', starts_at: '08:00', ends_at: '12:00', hourly_price: 20,
      });
      expect(await adapter.updateRate('q-2', { hourlyPrice: 22 })).toEqual({ ok: true, data: null });
      expect(callOf(statements[1], 'update')[1]).toEqual({ hourly_price: 22 });
      expect(await adapter.removeRate('q-2')).toEqual({ ok: true, data: null });
      expect(await adapter.createRate(rate)).toEqual({ ok: false, code: 'OVERLAP' });
    });
  });

  describe('rentals', () => {
    const ROW = {
      id: 'l-1',
      room_id: 'sala-1',
      renter_id: 'r-1',
      date: '2026-12-05',
      starts_at: '10:00:00',
      ends_at: '12:00:00',
      rent: '50.00',
      note: null,
      renters: { name: 'Ana' },
    };
    const RENTAL = {
      roomId: 'sala-1', renterId: 'r-1', date: '2026-12-05', startsAt: '10:00', endsAt: '12:00', rent: 50, note: null,
    };

    it('lists rentals with the renter name embedded', async () => {
      const { adapter, statements } = adapterWith([{ data: [ROW], error: null }]);
      expect(await adapter.listRentals()).toEqual({
        ok: true,
        data: [{
          id: 'l-1', ...RENTAL, startsAt: '10:00', endsAt: '12:00', renterName: 'Ana',
        }],
      });
      expect(callOf(statements[0], 'select')[1]).toContain('renters(name)');
    });

    it('creates a rental in snake_case and returns its id', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'l-9' }, error: null }]);
      expect(await adapter.createRental(RENTAL)).toEqual({ ok: true, data: { id: 'l-9' } });
      expect(callOf(statements[0], 'insert')[1]).toEqual({
        room_id: 'sala-1', renter_id: 'r-1', date: '2026-12-05', starts_at: '10:00', ends_at: '12:00', rent: 50, note: null,
      });
    });

    it('answers OVERLAP when the room is taken, on create and on update', async () => {
      const { adapter } = adapterWith([withCode('23P01'), withCode('23P01')]);
      expect(await adapter.createRental(RENTAL)).toEqual({ ok: false, code: 'OVERLAP' });
      expect(await adapter.updateRental('l-1', { startsAt: '09:00' })).toEqual({ ok: false, code: 'OVERLAP' });
    });

    it('answers INVALID outside the opening hours', async () => {
      const { adapter } = adapterWith([withCode('23514')]);
      expect(await adapter.createRental(RENTAL)).toEqual({ ok: false, code: 'INVALID' });
    });

    it('updates and removes by id, NOT_FOUND for a stale one', async () => {
      const { adapter, statements } = adapterWith([ROWS, NONE, ROWS, NONE]);
      expect(await adapter.updateRental('l-1', { rent: 60 })).toEqual({ ok: true, data: null });
      expect(callOf(statements[0], 'update')[1]).toEqual({ rent: 60 });
      expect(await adapter.updateRental('gone', { rent: 1 })).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.removeRental('l-1')).toEqual({ ok: true, data: null });
      expect(await adapter.removeRental('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('rent payments', () => {
    const PAY = {
      amount: 50, method: 'qr', paidOn: '2026-12-05', note: null,
    };
    const PAY_ROW = {
      amount: 50, method: 'qr', paid_on: '2026-12-05', note: null,
    };

    it('lists payments mapped to camelCase', async () => {
      const { adapter } = adapterWith([{
        data: [{
          id: 'p-1', rental_id: 'l-1', course_id: null, month: null, ...PAY_ROW, amount: '50.00',
        }],
        error: null,
      }]);
      expect(await adapter.listRentPayments()).toEqual({
        ok: true,
        data: [{
          id: 'p-1', rentalId: 'l-1', courseId: null, month: null, ...PAY,
        }],
      });
    });

    it('adds a payment for a rental, with no course or month', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'p-9' }, error: null }]);
      expect(await adapter.addRentPayment({ rentalId: 'l-1', ...PAY })).toEqual({ ok: true, data: { id: 'p-9' } });
      expect(statements[0].table).toBe('rent_payments');
      expect(callOf(statements[0], 'insert')[1]).toEqual({ rental_id: 'l-1', ...PAY_ROW });
    });

    it('adds a payment for a rented course month, with no rental', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'p-8' }, error: null }]);
      await adapter.addRentPayment({ courseId: 'c-1', month: '2026-12-01', ...PAY });
      expect(callOf(statements[0], 'insert')[1]).toEqual({ course_id: 'c-1', month: '2026-12-01', ...PAY_ROW });
    });

    it('refuses a payment that names no target, or both, with INVALID and no call', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.addRentPayment(PAY)).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.addRentPayment({
        rentalId: 'l-1', courseId: 'c-1', month: '2026-12-01', ...PAY,
      })).toEqual({ ok: false, code: 'INVALID' });
      expect(statements).toEqual([]);
    });

    it('removes a payment, NOT_FOUND for a stale id', async () => {
      const { adapter } = adapterWith([ROWS, NONE]);
      expect(await adapter.removeRentPayment('p-1')).toEqual({ ok: true, data: null });
      expect(await adapter.removeRentPayment('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('class cancellations', () => {
    it('lists cancellations with the reason embedded, whether it comes as an object, a list or nothing', async () => {
      const base = { course_id: 'c-1', date: '2026-12-07', starts_at: '19:00:00' };
      const { adapter, statements } = adapterWith([{
        data: [
          { id: 'k-1', ...base, class_cancellation_reasons: { reason: 'Teacher ill' } },
          { id: 'k-2', ...base, class_cancellation_reasons: [{ reason: 'Holiday' }] },
          { id: 'k-3', ...base, class_cancellation_reasons: null },
        ],
        error: null,
      }]);
      expect(await adapter.listCancellations()).toEqual({
        ok: true,
        data: [
          {
            id: 'k-1', courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: 'Teacher ill',
          },
          {
            id: 'k-2', courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: 'Holiday',
          },
          {
            id: 'k-3', courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: null,
          },
        ],
      });
      expect(callOf(statements[0], 'select')[1]).toContain('class_cancellation_reasons(reason)');
    });

    const CANCEL = {
      courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reason: 'Teacher ill',
    };

    it('cancels a date, then stores the reason', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'k-9' }, error: null }]);
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: true, data: { id: 'k-9' } });
      expect(statements.map((s) => s.table)).toEqual(['class_cancellations', 'class_cancellation_reasons']);
      expect(callOf(statements[0], 'insert')[1]).toEqual({ course_id: 'c-1', date: '2026-12-07', starts_at: '19:00' });
      expect(callOf(statements[1], 'insert')[1]).toEqual({ cancellation_id: 'k-9', reason: 'Teacher ill' });
    });

    it('stores no reason row when none is given', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'k-9' }, error: null }]);
      await adapter.cancelClassDate({ ...CANCEL, reason: null });
      await adapter.cancelClassDate({ ...CANCEL, reason: '' });
      expect(statements.map((s) => s.table)).toEqual(['class_cancellations', 'class_cancellations']);
    });

    it('removes the cancellation when its reason cannot be stored, and returns the failure', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'k-9' }, error: null }, FAILED]);
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(statements[2].table).toBe('class_cancellations');
      expect(callOf(statements[2], 'delete')).toBeDefined();
      expect(callOf(statements[2], 'eq')).toEqual(['eq', 'id', 'k-9']);
    });

    it('answers DUPLICATE for a second cancellation of one class and INVALID for a date with no class', async () => {
      const { adapter, statements } = adapterWith([withCode('23505'), withCode('23514')]);
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: false, code: 'DUPLICATE' });
      expect(await adapter.cancelClassDate(CANCEL)).toEqual({ ok: false, code: 'INVALID' });
      expect(statements).toHaveLength(2);
    });

    it('restores a date by deleting its cancellation; OVERLAP when a rental took the slot', async () => {
      const { adapter, statements } = adapterWith([ROWS, NONE, withCode('23P01')]);
      expect(await adapter.restoreClassDate('k-1')).toEqual({ ok: true, data: null });
      expect(statements[0].table).toBe('class_cancellations');
      expect(await adapter.restoreClassDate('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.restoreClassDate('k-2')).toEqual({ ok: false, code: 'OVERLAP' });
    });
  });

  describe('rent terms', () => {
    it('lists the agreed monthly rents', async () => {
      const { adapter, statements } = adapterWith([{ data: [{ course_id: 'c-1', monthly_rent: '300.00' }], error: null }]);
      expect(await adapter.listRentTerms()).toEqual({ ok: true, data: [{ courseId: 'c-1', monthlyRent: 300 }] });
      expect(statements[0].table).toBe('course_rent_terms');
    });

    it('saves one row per course, replacing it when it exists', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.saveRentTerms('c-1', 300)).toEqual({ ok: true, data: null });
      expect(callOf(statements[0], 'upsert')).toEqual([
        'upsert', { course_id: 'c-1', monthly_rent: 300 }, { onConflict: 'course_id' },
      ]);
    });

    it('removes the row for a null amount (hours x rate), even when there was none', async () => {
      const { adapter, statements } = adapterWith([NONE]);
      expect(await adapter.saveRentTerms('c-1', null)).toEqual({ ok: true, data: null });
      expect(callOf(statements[0], 'delete')).toBeDefined();
      expect(callOf(statements[0], 'eq')).toEqual(['eq', 'course_id', 'c-1']);
    });

    it('returns the code of a refused write', async () => {
      const { adapter } = adapterWith([FAILED, withCode('23514')]);
      expect(await adapter.saveRentTerms('c-1', 300)).toEqual({ ok: false, code: 'FORBIDDEN' });
      expect(await adapter.saveRentTerms('c-1', -1)).toEqual({ ok: false, code: 'INVALID' });
    });
  });
});
