import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SessionContext from '../../features/accounts/composition/SessionProvider';
import BackendContext from '../../shared/backend/BackendContext';
import MyClasses from './MyClasses';

vi.mock('../../data', () => ({ studio: { whatsapp: '+51 999 888 777' } }));

const ok = (data = null) => ({ ok: true, data });

const signedIn = {
  status: 'signed-in',
  session: { userId: 'user-1', email: 'valeria@example.test' },
  profile: { id: 'user-1', fullName: 'Valeria Montoya', isAdmin: false },
  start: vi.fn(async () => {}),
};
const signedOut = {
  status: 'signed-out', session: null, profile: null, start: vi.fn(async () => {}),
};

const CLASS = {
  courseId: 'c-1', date: '2026-12-21', startsAt: '19:00', endsAt: '20:30', enrolled: 4, absences: 1, makeups: 1,
};
const ROSTER = [
  { kind: 'enrolled', name: 'Ana Quispe Mamani', absent: false },
  { kind: 'enrolled', name: 'Carla Mendoza Pérez', absent: true },
  { kind: 'makeup', name: 'Rosa Huamán Torres', absent: false },
];

function renderPage({ session = signedIn, teacher = { teacherId: 't-1' } } = {}) {
  const courseAttendance = {
    myTeacher: vi.fn(async () => ok(teacher)),
    summaries: vi.fn(async () => ok([CLASS])),
    roster: vi.fn(async () => ok(ROSTER)),
  };
  const services = {
    courseAttendance,
    catalog: {
      loadCatalog: vi.fn(async () => ok({
        genres: [{ id: 'g-1', name: 'Salsa' }],
        courses: [{ id: 'c-1', genre_id: 'g-1', level: 'Principiantes' }],
        courseCycles: [{
          id: 'cy-1', course_id: 'c-1', starts_on: '2026-12-01', ends_on: '2026-12-31',
        }],
        cycleSlots: [1, 3].map((weekday) => ({
          id: `s-${weekday}`, cycle_id: 'cy-1', weekday, starts_at: '19:00:00', ends_at: '20:30:00',
        })),
        holidays: ['2026-12-08', '2026-12-09', '2026-12-25'].map((day) => ({ day, name: 'Feriado' })),
      })),
    },
  };
  render(
    <MemoryRouter initialEntries={['/my-classes']}>
      <BackendContext.Provider value={{ enabled: true, services }}>
        <SessionContext.Provider value={session}>
          <Routes>
            <Route path="/my-classes" element={<MyClasses />} />
            <Route path="/login" element={<p>Pantalla de ingreso</p>} />
          </Routes>
        </SessionContext.Provider>
      </BackendContext.Provider>
    </MemoryRouter>,
  );
  return courseAttendance;
}

describe('MyClasses', () => {
  beforeEach(() => {
    // 22:00 in Lima on the day of the class: it has ended.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T03:00:00Z') });
  });
  afterEach(() => vi.useRealTimers());

  it('shows the teacher the names, the absences and who recovers, with nothing to mark', async () => {
    const service = renderPage();

    const roster = await screen.findByRole('list', { name: 'Lista de la clase' });
    const rows = within(roster).getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining('Ana Quispe MamaniAsistió'),
      expect.stringContaining('Carla Mendoza PérezFaltó'),
      expect.stringContaining('Rosa Huamán TorresRecupera aquíAsistió'),
    ]);
    expect(screen.getByText('2 asistieron · 1 faltó')).toBeInTheDocument();
    expect(screen.getByText('Lunes 21 de diciembre de 2026 · 19:00 a 20:30')).toBeInTheDocument();
    expect(screen.getByText('Lunes y miércoles, 19:00 a 20:30')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lun 21 de diciembre/ })).toHaveTextContent('Hoy');
    expect(screen.getByText('No hay clase el 8, 9 y 25 de diciembre (feriados).')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Salsa · Principiantes' })).toBeInTheDocument();
    expect(within(roster).queryAllByRole('button')).toHaveLength(0);
    expect(within(roster).queryAllByRole('checkbox')).toHaveLength(0);
    expect(service.roster).toHaveBeenCalledWith({ courseId: 'c-1', date: '2026-12-21', startsAt: '19:00' });
  });

  it('colours each chip of an ended class by its state, as the mockup does', async () => {
    renderPage();

    const roster = await screen.findByRole('list', { name: 'Lista de la clase' });
    const chip = (text, row) => within(within(roster).getAllByRole('listitem')[row]).getByText(text);
    expect(chip('Asistió', 0)).toHaveClass('my-classes__chip', 'my-classes__chip--attended');
    expect(chip('Faltó', 1)).toHaveClass('my-classes__chip', 'my-classes__chip--absent');
    expect(chip('Recupera aquí', 2)).toHaveClass('my-classes__chip', 'my-classes__chip--makeup');
  });

  it('turns away an account that is not linked to a teacher, without asking for any class', async () => {
    const service = renderPage({ teacher: null });

    expect(await screen.findByText('No encontramos esta página')).toBeInTheDocument();
    expect(service.summaries).not.toHaveBeenCalled();
    expect(screen.queryByText('Mis clases')).not.toBeInTheDocument();
  });

  it('tells a teacher with no classes to write to the academy, with its WhatsApp number', async () => {
    const service = renderPage();
    service.summaries.mockResolvedValue(ok([]));

    expect(await screen.findByText('Todavía no tienes clases')).toBeInTheDocument();
    expect(screen.getByText(/escríbenos por WhatsApp al \+51 999 888 777\./)).toBeInTheDocument();
  });

  it('sends a visitor to sign in', async () => {
    renderPage({ session: signedOut });

    expect(await screen.findByText('Pantalla de ingreso')).toBeInTheDocument();
  });
});
