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
      public_title: 'Salsa con Ana',
      cancelled_at: null,
      cancel_reason: null,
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
          id: 'l-1',
          ...RENTAL,
          startsAt: '10:00',
          endsAt: '12:00',
          renterName: 'Ana',
          publicTitle: 'Salsa con Ana',
          cancelledAt: null,
          cancelReason: null,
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

    it('writes the public text as public_title', async () => {
      const { adapter, statements } = adapterWith([ROWS]);
      await adapter.updateRental('l-1', { publicTitle: 'Salsa con Ana' });
      expect(callOf(statements[0], 'update')[1]).toEqual({ public_title: 'Salsa con Ana' });
    });

    it('cancels a rental with an optional reason, stamping the time', async () => {
      const { adapter, statements } = adapterWith([ROWS, ROWS]);
      expect(await adapter.cancelRental('l-1', 'Broke the rules')).toEqual({ ok: true, data: null });
      await adapter.cancelRental('l-1');
      const first = callOf(statements[0], 'update')[1];
      expect(first.cancel_reason).toBe('Broke the rules');
      expect(new Date(first.cancelled_at).toISOString()).toBe(first.cancelled_at);
      expect(callOf(statements[0], 'eq')).toEqual(['eq', 'id', 'l-1']);
      expect(callOf(statements[1], 'update')[1].cancel_reason).toBeNull();
    });

    it('restores a rental by clearing both fields; OVERLAP when the room was taken, NOT_FOUND for a stale id', async () => {
      const { adapter, statements } = adapterWith([ROWS, withCode('23P01'), NONE]);
      expect(await adapter.restoreRental('l-1')).toEqual({ ok: true, data: null });
      expect(callOf(statements[0], 'update')[1]).toEqual({ cancelled_at: null, cancel_reason: null });
      expect(await adapter.restoreRental('l-2')).toEqual({ ok: false, code: 'OVERLAP' });
      expect(await adapter.restoreRental('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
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

    // The database refuses deleting a rental that has payments (rentals-open-decisions S1).
    it('says IN_USE when a rental or a repeating rental still has payments', async () => {
      const { adapter } = adapterWith([withCode('23503'), withCode('23503')]);
      expect(await adapter.removeRental('paid')).toEqual({ ok: false, code: 'IN_USE' });
      expect(await adapter.removeRecurringRental('paid')).toEqual({ ok: false, code: 'IN_USE' });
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
          id: 'p-1', rental_id: 'l-1', recurring_rental_id: null, month: null, ...PAY_ROW, amount: '50.00',
        }],
        error: null,
      }]);
      expect(await adapter.listRentPayments()).toEqual({
        ok: true,
        data: [{
          id: 'p-1', rentalId: 'l-1', recurringRentalId: null, month: null, ...PAY,
        }],
      });
    });

    it('adds a payment for a rental, with no repeating rental or month', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'p-9' }, error: null }]);
      expect(await adapter.addRentPayment({ rentalId: 'l-1', ...PAY })).toEqual({ ok: true, data: { id: 'p-9' } });
      expect(statements[0].table).toBe('rent_payments');
      expect(callOf(statements[0], 'insert')[1]).toEqual({ rental_id: 'l-1', ...PAY_ROW });
    });

    it('adds a payment for one month of a repeating rental, with no rental', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'p-8' }, error: null }]);
      await adapter.addRentPayment({ recurringRentalId: 'g-1', month: '2026-12-01', ...PAY });
      expect(callOf(statements[0], 'insert')[1]).toEqual({ recurring_rental_id: 'g-1', month: '2026-12-01', ...PAY_ROW });
    });

    it('refuses a payment that names no target, or both, with INVALID and no call', async () => {
      const { adapter, statements } = adapterWith([]);
      expect(await adapter.addRentPayment(PAY)).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.addRentPayment({
        rentalId: 'l-1', recurringRentalId: 'g-1', month: '2026-12-01', ...PAY,
      })).toEqual({ ok: false, code: 'INVALID' });
      expect(statements).toEqual([]);
    });

    it('removes a payment, NOT_FOUND for a stale id', async () => {
      const { adapter } = adapterWith([ROWS, NONE]);
      expect(await adapter.removeRentPayment('p-1')).toEqual({ ok: true, data: null });
      expect(await adapter.removeRentPayment('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('repeating rentals', () => {
    const ROW = {
      id: 'g-1',
      room_id: 'sala-1',
      renter_id: 'r-1',
      weekdays: [2],
      starts_at: '19:00:00',
      ends_at: '21:00:00',
      starts_on: '2026-12-01',
      ends_on: null,
      monthly_rent: '400.00',
      public_title: null,
      note: null,
      cancelled_from: null,
      cancel_reason: null,
      renters: { name: 'Ana' },
    };
    const FIELDS = {
      roomId: 'sala-1',
      renterId: 'r-1',
      weekdays: [2],
      startsAt: '19:00',
      endsAt: '21:00',
      startsOn: '2026-12-01',
      endsOn: null,
      monthlyRent: 400,
      publicTitle: null,
      note: null,
    };
    const FIELDS_ROW = {
      room_id: 'sala-1',
      renter_id: 'r-1',
      weekdays: [2],
      starts_at: '19:00',
      ends_at: '21:00',
      starts_on: '2026-12-01',
      ends_on: null,
      monthly_rent: 400,
      public_title: null,
      note: null,
    };

    it('lists them with HH:MM times, the rent as a number and the renter name embedded', async () => {
      const { adapter, statements } = adapterWith([{ data: [ROW, { ...ROW, id: 'g-2', monthly_rent: null }], error: null }]);
      const result = await adapter.listRecurringRentals();
      expect(result.data[0]).toEqual({
        id: 'g-1',
        ...FIELDS,
        renterName: 'Ana',
        cancelledFrom: null,
        cancelReason: null,
      });
      expect(result.data[1].monthlyRent).toBeNull();
      expect(statements[0].table).toBe('recurring_rentals');
      expect(callOf(statements[0], 'select')[1]).toContain('renters(name)');
    });

    it('creates one in snake_case and returns its id; OVERLAP when the room is taken', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'g-9' }, error: null }, withCode('23P01')]);
      expect(await adapter.createRecurringRental(FIELDS)).toEqual({ ok: true, data: { id: 'g-9' } });
      expect(callOf(statements[0], 'insert')[1]).toEqual(FIELDS_ROW);
      expect(await adapter.createRecurringRental(FIELDS)).toEqual({ ok: false, code: 'OVERLAP' });
    });

    it('updates only the fields given, removes by id, NOT_FOUND for a stale one', async () => {
      const { adapter, statements } = adapterWith([ROWS, NONE, ROWS, NONE]);
      expect(await adapter.updateRecurringRental('g-1', { monthlyRent: null })).toEqual({ ok: true, data: null });
      expect(callOf(statements[0], 'update')[1]).toEqual({ monthly_rent: null });
      expect(await adapter.updateRecurringRental('gone', { note: 'x' })).toEqual({ ok: false, code: 'NOT_FOUND' });
      expect(await adapter.removeRecurringRental('g-1')).toEqual({ ok: true, data: null });
      expect(statements[2].table).toBe('recurring_rentals');
      expect(await adapter.removeRecurringRental('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });

    it('cancels from a date with an optional reason and restores by clearing both', async () => {
      const { adapter, statements } = adapterWith([ROWS, ROWS, ROWS, withCode('23P01')]);
      expect(await adapter.cancelRecurringRental('g-1', { from: '2026-12-15', reason: 'Broke the rules' }))
        .toEqual({ ok: true, data: null });
      expect(callOf(statements[0], 'update')[1]).toEqual({ cancelled_from: '2026-12-15', cancel_reason: 'Broke the rules' });
      await adapter.cancelRecurringRental('g-1', { from: '2026-12-15' });
      expect(callOf(statements[1], 'update')[1].cancel_reason).toBeNull();
      expect(await adapter.restoreRecurringRental('g-1')).toEqual({ ok: true, data: null });
      expect(callOf(statements[2], 'update')[1]).toEqual({ cancelled_from: null, cancel_reason: null });
      expect(await adapter.restoreRecurringRental('g-1')).toEqual({ ok: false, code: 'OVERLAP' });
    });
  });

  describe('cancelled dates of a repeating rental', () => {
    it('lists them mapped to camelCase', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 'k-1', recurring_rental_id: 'g-1', date: '2026-12-15', reason: 'Holiday',
        }],
        error: null,
      }]);
      expect(await adapter.listRecurringCancellations()).toEqual({
        ok: true,
        data: [{
          id: 'k-1', recurringRentalId: 'g-1', date: '2026-12-15', reason: 'Holiday',
        }],
      });
      expect(statements[0].table).toBe('recurring_rental_cancellations');
    });

    it('cancels a date in snake_case; DUPLICATE for a second cancellation of that date', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'k-9' }, error: null }, withCode('23505')]);
      const cancel = { recurringRentalId: 'g-1', date: '2026-12-15', reason: 'Holiday' };
      expect(await adapter.cancelRecurringDate(cancel)).toEqual({ ok: true, data: { id: 'k-9' } });
      expect(callOf(statements[0], 'insert')[1]).toEqual({
        recurring_rental_id: 'g-1', date: '2026-12-15', reason: 'Holiday',
      });
      expect(await adapter.cancelRecurringDate(cancel)).toEqual({ ok: false, code: 'DUPLICATE' });
    });

    it('restores a date by deleting its row; OVERLAP when something took it, NOT_FOUND for a stale id', async () => {
      const { adapter, statements } = adapterWith([ROWS, withCode('23P01'), NONE]);
      expect(await adapter.restoreRecurringDate('k-1')).toEqual({ ok: true, data: null });
      expect(statements[0].table).toBe('recurring_rental_cancellations');
      expect(await adapter.restoreRecurringDate('k-2')).toEqual({ ok: false, code: 'OVERLAP' });
      expect(await adapter.restoreRecurringDate('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('changes of a rental', () => {
    it('lists the old dates of the moved rentals', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 'm-1', rental_id: 'r-1', old_date: '2026-12-09', old_starts_at: '12:00:00', old_ends_at: '14:00:00', reason: 'Trip',
        }],
        error: null,
      }]);
      expect(await adapter.listRentalPostponements()).toEqual({
        ok: true,
        data: [{
          id: 'm-1', rentalId: 'r-1', date: '2026-12-09', startsAt: '12:00', endsAt: '14:00', reason: 'Trip',
        }],
      });
      expect(statements[0].table).toBe('rental_postponements');
      expect(callOf(statements[0], 'order')).toEqual(['order', 'created_at']);
    });

    it('postpones through its function; OVERLAP when the room is taken', async () => {
      const calls = [];
      const answers = [{ data: null, error: null }, withCode('23P01')];
      const adapter = createRentalsAdminAdapter(async () => ({
        rpc: (...args) => { calls.push(args); return Promise.resolve(answers.shift()); },
      }));
      const slot = { date: '2026-12-16', startsAt: '12:00', endsAt: '13:30' };
      expect(await adapter.postponeRental('r-1', { ...slot, reason: 'Trip' })).toEqual({ ok: true, data: null });
      expect(calls[0]).toEqual(['admin_postpone_rental', {
        p_rental_id: 'r-1', p_date: '2026-12-16', p_starts_at: '12:00', p_ends_at: '13:30', p_reason: 'Trip',
      }]);
      expect(await adapter.postponeRental('r-1', slot)).toEqual({ ok: false, code: 'OVERLAP' });
      expect(calls[1][1].p_reason).toBeNull();
    });

    it('lists the agreements with their refund', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          id: 'g-1', rental_id: 'r-1', recurring_rental_id: null, month: null, agreement: 'Ok', amount: '20.00', method: 'transfer', refunded_on: '2026-12-04', created_at: '2026-12-04T15:00:00Z',
        }],
        error: null,
      }]);
      expect(await adapter.listRentAgreements()).toEqual({
        ok: true,
        data: [{
          id: 'g-1', rentalId: 'r-1', recurringRentalId: null, month: null, text: 'Ok', amount: 20, method: 'transfer', refundedOn: '2026-12-04', createdAt: '2026-12-04T15:00:00Z',
        }],
      });
      expect(statements[0].table).toBe('rental_agreements');
    });

    it('records an agreement of one rental or one month, never both, and removes it', async () => {
      const { adapter, statements } = adapterWith([{ data: { id: 'g-9' }, error: null }, ROWS, NONE]);
      expect(await adapter.addRentAgreement({
        recurringRentalId: 'w-1', month: '2026-12-01', text: 'Ok', amount: 80, method: 'cash', refundedOn: '2026-12-04',
      })).toEqual({ ok: true, data: { id: 'g-9' } });
      expect(callOf(statements[0], 'insert')[1]).toEqual({
        recurring_rental_id: 'w-1', month: '2026-12-01', agreement: 'Ok', amount: 80, method: 'cash', refunded_on: '2026-12-04',
      });
      expect(await adapter.addRentAgreement({ text: 'Ok' })).toEqual({ ok: false, code: 'INVALID' });
      expect(await adapter.removeRentAgreement('g-9')).toEqual({ ok: true, data: null });
      expect(await adapter.removeRentAgreement('gone')).toEqual({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('no longer here', () => {
    it('leaves the academy and rent-terms methods to the courses adapter or nowhere', () => {
      const { adapter } = adapterWith([]);
      ['listCancellations', 'cancelClassDate', 'restoreClassDate', 'listRentTerms', 'saveRentTerms']
        .forEach((name) => expect(adapter[name]).toBeUndefined());
    });
  });
});
