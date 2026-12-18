import { listRows } from './rentalsListRows';

const TODAY = '2099-02-04'; // a Wednesday
const rental = (id, date, extra = {}) => ({
  id, roomId: 's1', renterName: 'Ana Ruiz', date, startsAt: '10:00:00', endsAt: '12:00:00', rent: 80, cancelledAt: null, cancelReason: null, ...extra,
});
const repeating = (id, extra = {}) => ({
  id,
  roomId: 's1',
  renterName: 'Beto Luna',
  weekdays: [4, 5],
  startsAt: '15:00:00',
  endsAt: '17:00:00',
  startsOn: '2099-01-01',
  endsOn: null,
  monthlyRent: null,
  cancelledFrom: null,
  cancelReason: null,
  ...extra,
});
const data = (extra = {}) => ({
  rates: [{
    id: 'r', roomId: 's1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40,
  }],
  rentals: [],
  recurringRentals: [],
  cancellations: [],
  payments: [],
  ...extra,
});
const rowsOf = (extra, when = 'upcoming') => listRows({ data: data(extra), today: TODAY, when });

describe('listRows', () => {
  it('makes one row of a single rental: who, when, rent and what it owes', () => {
    const [row] = rowsOf({ rentals: [rental('a', '2099-02-10')] });
    expect(row).toMatchObject({
      kind: 'rental', id: 'a', name: 'Ana Ruiz', repeats: false, rentText: 'S/\u00a080.00', stateText: 'Debe S/\u00a080.00',
    });
    expect(row.whenText).toContain('10:00–12:00');
  });

  it('says a covered rental is paid and a cancelled one is cancelled with its reason', () => {
    const rows = rowsOf({
      rentals: [rental('a', '2099-02-10'), rental('b', '2099-02-11', { cancelledAt: 'x', cancelReason: 'Ruido' })],
      payments: [{ rentalId: 'a', amount: 80 }],
    });
    expect(rows.map((r) => r.stateText)).toEqual(['Pagado', 'Cancelado · Ruido']);
  });

  it('makes one row of a repeating rental, with its days in words and the current month', () => {
    const rows = rowsOf({ recurringRentals: [repeating('rr')] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'recurring', id: 'rr', name: 'Beto Luna (se repite)', who: 'Beto Luna', repeats: true, whenText: 'Jueves y viernes, 15:00–17:00',
    });
    // February 2099: Thursdays and Fridays are 8 dates of 2 h at S/ 40.
    expect(rows[0].rentText).toBe('S/\u00a0640.00');
    expect(rows[0].stateText).toBe('Febrero debe S/\u00a0640.00');
  });

  it('says the month is paid, and the agreed monthly rent as agreed', () => {
    const [row] = rowsOf({
      recurringRentals: [repeating('rr', { monthlyRent: 250 })],
      payments: [{ recurringRentalId: 'rr', month: '2099-02-01', amount: 250 }],
    });
    expect(row.rentText).toBe('S/\u00a0250.00 al mes, acordado');
    expect(row.stateText).toBe('Febrero pagado');
  });

  it('says a prorated agreed month in words, with the rent it charges', () => {
    const recurringRentals = [repeating('rr', { weekdays: [4], startsOn: '2099-02-12', monthlyRent: 300 })];
    const [row] = rowsOf({ recurringRentals });
    // February 2099 has Thursdays 5, 12, 19 and 26; from the 12th it keeps 3 of 4.
    expect(row.stateText).toBe('Febrero debe S/\u00a0225.00 · proporcional: 3 de 4 fechas');
    const [whole] = rowsOf({ recurringRentals: [{ ...recurringRentals[0], startsOn: '2099-01-01' }] });
    expect(whole.stateText).toBe('Febrero debe S/\u00a0300.00');
  });

  it('says an overpaid rental and an overpaid month, with the extra', () => {
    const [repeatingRow, single] = rowsOf({
      rentals: [rental('a', '2099-02-10')],
      recurringRentals: [repeating('rr', { monthlyRent: 250 })],
      payments: [
        { rentalId: 'a', amount: 100 },
        { recurringRentalId: 'rr', month: '2099-02-01', amount: 300 },
      ],
    });
    expect(repeatingRow.stateText).toBe('Febrero · Pagado de más: S/\u00a050.00');
    expect(single.stateText).toBe('Pagado de más: S/\u00a020.00');
  });

  it('puts a repeating rental under "Pasados" once it has no dates from today on', () => {
    const ended = repeating('rr', { endsOn: '2099-01-31' });
    const cancelled = repeating('rc', { cancelledFrom: '2099-02-01' });
    expect(rowsOf({ recurringRentals: [ended, cancelled] })).toEqual([]);
    expect(rowsOf({ recurringRentals: [ended, cancelled] }, 'past').map((r) => r.id)).toEqual(['rr', 'rc']);
  });

  it('puts single rentals by their date, the next one first and the past ones latest first', () => {
    const rentals = [rental('b', '2099-02-12'), rental('a', '2099-02-10'), rental('x', '2099-01-01'), rental('y', '2099-01-20')];
    expect(rowsOf({ rentals }).map((r) => r.id)).toEqual(['a', 'b']);
    expect(rowsOf({ rentals }, 'past').map((r) => r.id)).toEqual(['y', 'x']);
  });
});
