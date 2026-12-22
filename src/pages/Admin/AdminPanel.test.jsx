import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminPanel from './AdminPanel';

// Today in Lima is Thursday 2026-12-24 (noon there).
const NOW = new Date('2026-12-24T17:00:00Z');

const CATALOG = {
  rooms: [{ id: 'room', name: 'Sala' }],
  genres: [{ id: 'salsa', name: 'Salsa' }],
  courses: [{
    id: 'c1', genre_id: 'salsa', room_id: 'room', level: 'Principiantes',
  }],
  courseCycles: [{
    id: 'y1', course_id: 'c1', starts_on: '2026-12-01', ends_on: '2026-12-31',
  }],
  cycleSlots: [{
    id: 's1', cycle_id: 'y1', weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
  }],
  holidays: [{ day: '2026-12-25', name: 'Navidad' }],
  classCancellations: [{
    id: 'k1', course_id: 'c1', date: '2026-12-14', starts_at: '19:00:00',
  }],
  classPostponements: [],
  classReplacements: [],
  singleClassOffers: [],
};

const ok = (data) => ({ ok: true, data });
const answers = (data) => vi.fn(async () => ok(data));
const noMoney = {
  studentPayments: 0,
  studentCents: 0,
  refunds: 0,
  refundCents: 0,
  makeups: 0,
  compensations: 0,
  discounts: 0,
  discountCents: 0,
};
const nothingPending = {
  enrollments: 0, oldestDay: null, duplicates: 0, duplicateName: null,
};

function services(overrides = {}) {
  return {
    catalog: { loadCatalog: answers(CATALOG) },
    panelAdmin: {
      pending: answers({
        enrollments: 4, oldestDay: '2026-11-30', duplicates: 1, duplicateName: 'Ana Quispe',
      }),
      money: vi.fn(async (month) => ok(month === '2026-12' ? {
        ...noMoney,
        studentPayments: 18,
        studentCents: 324000,
        refunds: 1,
        refundCents: 2000,
        makeups: 2,
        discounts: 1,
        discountCents: 2000,
      } : noMoney)),
      postponementMisses: answers(new Map()),
      absences: vi.fn(async ({ from }) => ok(from === '2026-12-01' ? [{
        personId: 'a', name: 'Ana Quispe Mamani', courseId: 'c1', absences: 3, classes: 4,
      }] : [])),
    },
    coursesAdmin: { listAgreements: answers([]) },
    subscriptionsAdmin: { listDetails: answers([{ status: 'confirmed', plans: [{ id: 'p1', courseId: 'c1', cycleId: 'y1' }] }]) },
    rentalsAdmin: {
      listRentals: answers([]),
      listRecurringRentals: answers([]),
      listRecurringCancellations: answers([]),
      listRentPayments: answers([]),
      listRates: answers([]),
      listRentAgreements: answers([]),
    },
    teacherPaymentsAdmin: { listPayments: answers([{ teacherId: 't', amount: 870 }]) },
    courseAttendance: {
      summaries: vi.fn(async ({ from }) => ok(from === '2026-12-01' ? [{
        courseId: 'c1', date: '2026-12-07', startsAt: '19:00', endsAt: '20:30', newDate: null, newEndsAt: null, enrolled: 10, absences: 1,
      }] : [])),
    },
    singleClassesAdmin: {
      list: answers([{
        day: '2026-12-05', genreName: 'Salsa', confirmed: 18, attended: 16, owed: 0, cancelledAt: null,
      }]),
    },
    ...overrides,
  };
}

const renderPage = (given = services()) => render(
  <BackendContext.Provider value={{ enabled: true, services: given }}>
    <MemoryRouter>
      <AdminPanel />
    </MemoryRouter>
  </BackendContext.Provider>,
);

const block = (name) => screen.getByRole('region', { name });
const text = (node) => node.textContent.replace(/\u00a0/g, ' ');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query === '(min-width: 900px)', addEventListener: () => {}, removeEventListener: () => {},
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('AdminPanel', () => {
  it('lists what waits, with the screen that solves each row', async () => {
    renderPage();

    const pending = block('Pendientes');
    expect(await within(pending).findByRole('link', { name: 'Ver inscripciones' })).toHaveAttribute('href', '/admin/subscriptions');
    expect(text(pending)).toContain('4inscripciones por confirmarLa más antigua es del 30 de noviembre.');
    expect(text(pending)).toContain('1acuerdo por registrarSalsa · Principiantes, clase del 14 de diciembre.');
    expect(within(pending).getByRole('link', { name: 'Ver acuerdo' })).toHaveAttribute('href', '/admin/courses/c1?acuerdos=2026-12-14T19:00');
    expect(text(pending)).toContain('1persona posiblemente duplicadaAna Quispe: mismo correo o teléfono que otra persona.');
    expect(within(pending).getByRole('link', { name: 'Ver personas' })).toHaveAttribute('href', '/admin/people');
  });

  it('lists the single classes with agreements to record, past or to come', async () => {
    const one = (id, name, day, owed) => ({
      id, name, day, owed, genreName: 'Salsa', confirmed: 0, attended: 0, cancelledAt: '2026-12-01T15:00:00Z',
    });
    const list = vi.fn(async (view) => ok(view === 'past'
      ? [one('s1', 'Taller de giros de salsa', '2026-12-12', 11), one('s2', 'Bachata sensual', '2026-12-05', 0)]
      : [one('s3', 'Clase abierta', '2026-12-28', 1)]));
    renderPage(services({ singleClassesAdmin: { list } }));

    const pending = block('Pendientes');
    const rowOf = async (name) => (await within(pending).findByText(name)).closest('li');
    const past = await rowOf('Taller de giros de salsa, clase suelta del 12 de diciembre.');
    expect(text(past)).toContain('11acuerdos por registrar');
    expect(within(past).getByRole('link', { name: 'Ver acuerdos' })).toHaveAttribute('href', '/admin/single-classes/s1');
    const next = await rowOf('Clase abierta, clase suelta del 28 de diciembre.');
    expect(text(next)).toContain('1acuerdo por registrar');
    expect(within(next).getByRole('link', { name: 'Ver acuerdo' })).toHaveAttribute('href', '/admin/single-classes/s3');
    expect(within(pending).queryByText(/Bachata sensual/)).not.toBeInTheDocument();
  });

  it('shows no row at zero, and says when nothing is pending', async () => {
    renderPage(services({
      panelAdmin: { ...services().panelAdmin, pending: answers(nothingPending) },
      subscriptionsAdmin: { listDetails: answers([]) },
    }));

    expect(await within(block('Pendientes')).findByText('No hay nada pendiente.')).toBeInTheDocument();
    expect(within(block('Pendientes')).queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the free hours of the next seven days', async () => {
    renderPage();

    const salon = block('El salón, próximos 7 días');
    const table = await within(salon).findByRole('table', { name: 'Horas libres del salón en los próximos 7 días' });
    const [, first, second] = within(table).getAllByRole('row');
    expect(text(first)).toBe('Jueves 24HoySin clasesSin alquileres08:00–22:3014 h 30 min');
    expect(text(second)).toContain('Feriado: Navidad');
    expect(within(salon).getByRole('link', { name: 'Abrir calendario' })).toHaveAttribute('href', '/admin/rentals');
  });

  it('shows the current month, and the previous one when chosen', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByText('Jueves 24 de diciembre de 2026')).toBeInTheDocument();
    expect(screen.getByText('Hasta hoy, jueves 24 de diciembre.')).toBeInTheDocument();
    await within(block('Academia')).findByText('Cobrado a alumnos');
    expect(text(block('Academia'))).toContain('Cobrado a alumnos18 pagosS/ 3,240.00');
    expect(text(block('Academia'))).toContain('Devuelto a alumnos1 devoluciónS/ 20.00');
    expect(text(block('Academia'))).toContain('Pagado a profesores1 profesorS/ 870.00');
    expect(text(block('Academia'))).toContain('También se acordaron 2 recuperaciones y 1 descuento de S/ 20.00.');
    expect(await within(block('Asistencia por curso')).findByRole('table')).toHaveTextContent('Salsa · Principiantes11');
    expect(await within(block('Alumnos con 3 faltas o más')).findByRole('link', { name: 'Abrir la asistencia de Ana Quispe Mamani' }))
      .toHaveAttribute('href', '/admin/people/a?tab=attendance');
    expect(text(await within(block('Clases sueltas por género')).findByRole('table'))).toContain('Salsa1181689 %');
    expect(screen.queryByText(/ganancia|utilidad/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Noviembre 2026' }));

    expect(screen.getByText('Del 1 al 30 de noviembre.')).toBeInTheDocument();
    expect(await within(block('Asistencia por curso')).findByText('No hubo clases de cursos en el mes.')).toBeInTheDocument();
    expect(await within(block('Alumnos con 3 faltas o más')).findByText('Nadie llegó a 3 faltas en el mes.')).toBeInTheDocument();
    expect(await within(block('Clases sueltas por género')).findByText('No hubo clases sueltas en el mes.')).toBeInTheDocument();
  });

  it('shows apart what was returned to renters, only when there is any', async () => {
    const rentalsAdmin = {
      ...services().rentalsAdmin,
      listRentals: answers([{
        id: 'r1', renterId: 'x', date: '2026-12-10', rent: 80, cancelledAt: null,
      }]),
      listRentPayments: answers([{ rentalId: 'r1', amount: 80 }]),
      listRentAgreements: answers([{ rentalId: 'r1', amount: 20 }]),
    };
    renderPage(services({ rentalsAdmin }));

    await within(block('Alquileres')).findByText('Devuelto a arrendatarios');
    expect(text(block('Alquileres'))).toContain('CobradoSin contar lo devueltoS/ 60.00');
    expect(text(block('Alquileres'))).toContain('Devuelto a arrendatarios1 devoluciónS/ 20.00');
  });

  it('counts the courses with classes and nobody enrolled in one line, not in the table', async () => {
    const summary = (courseId, enrolled) => ({
      courseId, date: '2026-12-07', startsAt: '19:00', endsAt: '20:30', newDate: null, newEndsAt: null, enrolled, absences: 0,
    });
    const summaries = answers([summary('c1', 10), summary('c2', 0), summary('c3', 0)]);
    renderPage(services({ courseAttendance: { summaries } }));

    const own = block('Asistencia por curso');
    expect(await within(own).findByText('2 cursos tuvieron clases sin ningún inscrito.')).toBeInTheDocument();
    expect(within(own).getAllByRole('row')).toHaveLength(2);
  });

  it('makes each pending row one link on a phone, named by what it shows', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false, addEventListener: () => {}, removeEventListener: () => {},
    }));
    renderPage();

    const pending = block('Pendientes');
    expect(await within(pending).findByRole('link', { name: /4 ?inscripciones por confirmar/ })).toHaveAttribute('href', '/admin/subscriptions');
    expect(within(pending).getByRole('link', { name: /Salsa · Principiantes, clase del 14 de diciembre/ })).toHaveAttribute('href', '/admin/courses/c1?acuerdos=2026-12-14T19:00');
    expect(within(pending).getByRole('link', { name: /Ana Quispe/ })).toHaveAttribute('href', '/admin/people');
    expect(await within(block('El salón, próximos 7 días')).findByText('Feriado: Navidad')).toBeInTheDocument();
  });

  it('reads the catalog again after a failed read of it', async () => {
    const user = userEvent.setup();
    const good = services();
    const loadCatalog = vi.fn(good.catalog.loadCatalog).mockResolvedValueOnce({ ok: false, code: 'UNKNOWN' });
    renderPage(services({ catalog: { loadCatalog } }));

    const pending = block('Pendientes');
    await user.click(await within(pending).findByRole('button', { name: 'Reintentar' }));
    expect(await within(pending).findByRole('link', { name: 'Ver acuerdo' })).toBeInTheDocument();
  });

  it('keeps the rest of the page when a read fails, and reads it again', async () => {
    const user = userEvent.setup();
    const money = vi.fn(async () => ok(noMoney)).mockResolvedValueOnce({ ok: false, code: 'UNKNOWN' });
    renderPage(services({ panelAdmin: { ...services().panelAdmin, money } }));

    const alert = await within(block('Academia')).findByRole('alert');
    expect(alert).toHaveTextContent('No pudimos cargar el dinero de la academia. Inténtalo de nuevo.');
    expect(await within(block('Alquileres')).findByText('Falta cobrar')).toBeInTheDocument();
    await user.click(within(alert).getByRole('button', { name: 'Reintentar' }));
    expect(await within(block('Academia')).findByText('Cobrado a alumnos')).toBeInTheDocument();
  });
});
