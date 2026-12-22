/* eslint-disable import/no-extraneous-dependencies -- a test helper, imported by tests only */
/**
 * What the tests of the rentals pages share: the fixtures, fake services that
 * keep what they are told in memory, and a render of the rentals routes as the
 * app nests them (the admin frame, the workspace, the page of the address).
 */
import {
  fireEvent, render, screen, within,
} from '@testing-library/react';
import {
  MemoryRouter, Route, Routes, useParams,
} from 'react-router-dom';
import { vi } from 'vitest';

import { useRentalsWorkspace } from '../../features/rentals/ui/RentalsWorkspace';
import { weekdayOf } from '../../shared/limaCalendar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminFrame from './AdminFrame';
import AdminRentals from './AdminRentals';
import AdminRentalsCalendar from './AdminRentalsCalendar';
import AdminRentalsList from './AdminRentalsList';
import AdminRentalsRates from './AdminRentalsRates';

// Far from today either way, so "Próximos" and "Pasados" never depend on the clock.
export const FUTURE = '2099-02-03';
export const PAST = '2000-03-07';

export const RENTERS = [
  { id: 'r1', name: 'Ana Ruiz' },
  { id: 'r2', name: 'Beto Luna' },
];
export const RATE = {
  id: 'rt1', roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40,
};
export const rental = (id, date, startsAt, endsAt, rent, renter = RENTERS[0], extra = {}) => ({
  id,
  roomId: 'sala-1',
  renterId: renter.id,
  renterName: renter.name,
  date,
  startsAt,
  endsAt,
  rent,
  note: null,
  publicTitle: null,
  cancelledAt: null,
  cancelReason: null,
  ...extra,
});
// A rental that repeats, on Thursdays by default (FUTURE is a Tuesday: no class on it).
export const repeating = (id, extra = {}) => ({
  id,
  roomId: 'sala-1',
  renterId: 'r2',
  renterName: 'Beto Luna',
  weekdays: [4],
  startsAt: '18:00',
  endsAt: '20:00',
  startsOn: '2099-01-01',
  endsOn: null,
  monthlyRent: null,
  publicTitle: null,
  note: null,
  cancelledFrom: null,
  cancelReason: null,
  ...extra,
});
export const payment = (id, amount, extra = {}) => ({
  id, rentalId: 'rent-future', recurringRentalId: null, month: null, amount, method: 'cash', paidOn: '2099-01-01', note: null, ...extra,
});

function rentalsServices(overrides) {
  const state = {
    renters: RENTERS,
    rates: [RATE],
    rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80), rental('rent-past', PAST, '09:00', '10:00', 40, RENTERS[1])],
    recurring: [],
    recurringCancellations: [],
    payments: [],
    postponements: [],
    agreements: [],
    classCancellations: [],
    singleClassOffers: [],
    rooms: [{ id: 'sala-1', name: 'Sala 1' }],
    ...overrides,
  };
  const rows = () => ({
    rooms: state.rooms,
    singleClassOffers: state.singleClassOffers,
    genres: [{ id: 'salsa', name: 'Salsa', position: 1 }, { id: 'tango', name: 'Tango', position: 2 }],
    teachers: [],
    teacherGenres: [],
    holidays: [],
    courses: [{
      id: 'c1', genre_id: 'salsa', teacher_id: null, room_id: 'sala-1', level: null, note: null,
    }],
    courseCycles: [{
      id: 'cy1', course_id: 'c1', starts_on: '2000-01-01', ends_on: null,
    }],
    cycleSlots: [{
      id: 'sl1', cycle_id: 'cy1', weekday: weekdayOf(FUTURE), starts_at: '19:00:00', ends_at: '21:00:00',
    }],
    // The public catalog's own read must not be what the admin screen trusts for cancelled classes.
    classCancellations: [],
  });
  const ok = (data = null) => vi.fn(async () => ({ ok: true, data }));
  return {
    catalog: { loadCatalog: vi.fn(async () => ({ ok: true, data: rows() })) },
    coursesAdmin: {
      listCancellations: vi.fn(async () => ({ ok: true, data: state.classCancellations })),
      listChangeReasons: vi.fn(async () => ({
        ok: true,
        data: [
          { id: 'academy-maintenance', party: 'academy', label: 'Mantenimiento del local' },
          { id: 'other', party: 'other', label: 'Otro motivo' },
        ],
      })),
      cancelClassDate: vi.fn(async (cancel) => {
        state.classCancellations.push({
          id: 'x1', courseId: cancel.courseId, date: cancel.date, startsAt: cancel.startsAt, reason: null,
        });
        return { ok: true, data: { id: 'x1' } };
      }),
      ...overrides.courses,
    },
    rentalsAdmin: {
      listRenters: vi.fn(async () => ({ ok: true, data: state.renters })),
      listRates: vi.fn(async () => ({ ok: true, data: state.rates })),
      listRentals: vi.fn(async () => ({ ok: true, data: state.rentals })),
      listRecurringRentals: vi.fn(async () => ({ ok: true, data: state.recurring })),
      listRecurringCancellations: vi.fn(
        async () => ({ ok: true, data: state.recurringCancellations }),
      ),
      listRentPayments: vi.fn(async () => ({ ok: true, data: state.payments })),
      listRentalPostponements: vi.fn(async () => ({ ok: true, data: state.postponements })),
      listRentAgreements: vi.fn(async () => ({ ok: true, data: state.agreements })),
      postponeRental: ok(),
      addRentAgreement: ok({ id: 'g-new' }),
      removeRentAgreement: ok(),
      createRental: ok({ id: 'new' }),
      updateRental: ok(),
      removeRental: ok(),
      cancelRental: ok(),
      restoreRental: ok(),
      createRecurringRental: ok({ id: 'new-rec' }),
      updateRecurringRental: ok(),
      removeRecurringRental: ok(),
      cancelRecurringRental: ok(),
      restoreRecurringRental: ok(),
      cancelRecurringDate: ok({ id: 'rc-new' }),
      restoreRecurringDate: ok(),
      addRentPayment: ok({ id: 'p-new' }),
      removeRentPayment: ok(),
      createRate: ok({ id: 'rt2' }),
      updateRate: ok(),
      removeRate: ok(),
      ...overrides.admin,
    },
  };
}

// A stand-in page that opens the detail of /detail/:kind/:id, as Calendario and Lista will.
function DetailOpener() {
  const { kind, id } = useParams();
  const { openDetail } = useRentalsWorkspace();
  return <button type="button" onClick={() => openDetail({ kind, id })}>Abrir detalle</button>;
}

/** Renders the rentals page of `path` and returns the fake services it reads and writes. */
export function renderRentals(path, overrides = {}) {
  const services = rentalsServices(overrides);
  render(
    <MemoryRouter initialEntries={[path]}>
      <BackendContext.Provider value={{ enabled: true, services }}>
        <Routes>
          <Route element={<AdminFrame />}>
            <Route path="/admin/rentals" element={<AdminRentals />}>
              <Route index element={<AdminRentalsCalendar />} />
              <Route path="list" element={<AdminRentalsList />} />
              <Route path="rates" element={<AdminRentalsRates />} />
              <Route path="detail/:kind/:id" element={<DetailOpener />} />
            </Route>
          </Route>
        </Routes>
      </BackendContext.Provider>
    </MemoryRouter>,
  );
  return services;
}

export const openNewRental = async (user) => {
  await user.click(await screen.findByRole('button', { name: 'Nuevo alquiler' }));
  return screen.getByRole('dialog', { name: 'Nuevo alquiler' });
};
export const set = (dialog, label, value) => fireEvent.change(
  within(dialog).getByLabelText(label),
  { target: { value } },
);
export const fill = (dialog, { date = FUTURE, from, to }) => {
  set(dialog, 'Fecha', date);
  set(dialog, 'Desde', from);
  set(dialog, 'Hasta', to);
};
