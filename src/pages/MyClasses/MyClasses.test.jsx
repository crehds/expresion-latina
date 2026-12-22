import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';
import SessionContext from '../../features/accounts/composition/SessionProvider';
import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import BackendContext from '../../shared/backend/BackendContext';
import MyClasses from './MyClasses';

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

// The login page, showing where it was told to come back to after signing in.
function LoginProbe() {
  const { state } = useLocation();
  return (
    <>
      <p>Pantalla de ingreso</p>
      <p>{`back to ${state?.from ?? 'nowhere'}`}</p>
    </>
  );
}

function renderPage({
  session = signedIn, teacher = { teacherId: 't-1' }, mySingleClasses, roster = ROSTER, summaries = [CLASS],
} = {}) {
  const courseAttendance = {
    myTeacher: vi.fn(async () => ok(teacher)),
    summaries: vi.fn(async () => ok(summaries)),
    roster: vi.fn(async () => ok(roster)),
  };
  const services = {
    courseAttendance,
    ...(mySingleClasses && { mySingleClasses }),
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
        <ContentContext.Provider value={{ status: 'ready', studio: { whatsapp: '+51 999 888 777' } }}>
          <SessionContext.Provider value={session}>
            <Routes>
              <Route path="/my-classes" element={<MyClasses />} />
              <Route path="/login" element={<LoginProbe />} />
            </Routes>
          </SessionContext.Provider>
        </ContentContext.Provider>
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
    expect(screen.queryByText(/«Participante»/)).not.toBeInTheDocument();
  });

  // The owner, 2026-12-09: an account that did not give its consent shows no name to a teacher;
  // the teacher still counts it, as "Participante", and a note says why.
  it('shows a person whose name is hidden as "Participante", and says why', async () => {
    renderPage({
      roster: [
        { kind: 'enrolled', name: 'Ana Quispe Mamani', absent: false },
        { kind: 'enrolled', name: null, absent: false },
        { kind: 'enrolled', name: null, absent: true },
      ],
    });

    const roster = await screen.findByRole('list', { name: 'Lista de la clase' });
    const rows = within(roster).getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining('Ana Quispe MamaniAsistió'),
      expect.stringContaining('ParticipanteAsistió'),
      expect.stringContaining('ParticipanteFaltó'),
    ]);
    expect(screen.getByText('«Participante» es una persona que no dio su consentimiento para mostrar su nombre.'))
      .toBeInTheDocument();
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

  it('sends a visitor to sign in, and back to Mis clases afterwards', async () => {
    renderPage({ session: signedOut });

    expect(await screen.findByText('Pantalla de ingreso')).toBeInTheDocument();
    expect(screen.getByText('back to /my-classes')).toBeInTheDocument();
  });

  describe('the single classes of the month', () => {
    const SINGLE = {
      id: 'sc-1', name: 'Taller de giros de salsa', genreName: 'Salsa', day: '2026-12-26', startsAt: '19:00', endsAt: '21:00', places: 20, signedUp: 18,
    };
    const NAMES = Array.from({ length: 18 }, (_, i) => ({ name: `Alumno ${String(i + 1).padStart(2, '0')} Apellido`, absent: false }));
    const singles = (classes = [SINGLE], roster = NAMES) => ({
      listClasses: vi.fn(async () => ok(classes)),
      roster: vi.fn(async () => ok(roster)),
    });

    it('shows the class with its count and the first names, and asks the month and the roster of the class', async () => {
      const mySingleClasses = singles();
      renderPage({ mySingleClasses });

      const card = (await screen.findByRole('heading', { level: 2, name: 'Taller de giros de salsa' })).closest('section');
      expect(within(card).getByText('Clase suelta')).toBeInTheDocument();
      expect(within(card).getByText('Sábado 26 de diciembre de 2026 · 19:00 a 21:00')).toBeInTheDocument();
      expect(within(card).getByText('Próxima')).toBeInTheDocument();
      expect(within(card).getByText('18 inscritos')).toBeInTheDocument();
      expect(await within(card).findByText('Alumno 01 Apellido')).toBeInTheDocument();
      expect(within(card).getAllByRole('listitem')).toHaveLength(6);
      expect(within(card).getByText('y 12 personas más')).toBeInTheDocument();
      expect(within(card).getByText('Solo ves nombres. La academia confirma los pagos y registra la asistencia.')).toBeInTheDocument();
      expect(mySingleClasses.listClasses).toHaveBeenCalledWith('2026-12-01', '2026-12-31');
      expect(mySingleClasses.roster).toHaveBeenCalledWith('sc-1');
    });

    it('shows every name on asking, and offers nothing to mark', async () => {
      renderPage({ mySingleClasses: singles() });

      const card = (await screen.findByRole('heading', { level: 2, name: 'Taller de giros de salsa' })).closest('section');
      await userEvent.click(await within(card).findByRole('button', { name: 'y 12 personas más' }));

      expect(within(card).getAllByRole('listitem')).toHaveLength(18);
      expect(within(card).queryAllByRole('checkbox')).toHaveLength(0);
    });

    it('shows a person whose name is hidden as "Participante", and says why', async () => {
      renderPage({ mySingleClasses: singles([SINGLE], [{ name: null, absent: false }, { name: 'Carla Mendoza', absent: false }]) });

      const list = await screen.findByRole('list', { name: 'Inscritos a la clase suelta' });
      expect(await within(list).findByText('Participante')).toBeInTheDocument();
      expect(within(list).getByText('Carla Mendoza')).toBeInTheDocument();
      const card = list.closest('section');
      expect(within(card).getByText('«Participante» es una persona que no dio su consentimiento para mostrar su nombre.'))
        .toBeInTheDocument();
    });

    it('marks who did not come', async () => {
      renderPage({ mySingleClasses: singles([SINGLE], [{ name: 'Carla Mendoza', absent: true }]) });

      const list = await screen.findByRole('list', { name: 'Inscritos a la clase suelta' });
      expect(await within(list).findByText('Faltó')).toBeInTheDocument();
    });

    it('does not tell a teacher with only single classes that there are no classes', async () => {
      const service = renderPage({ mySingleClasses: singles() });
      service.summaries.mockResolvedValue(ok([]));

      await screen.findByRole('heading', { level: 2, name: 'Taller de giros de salsa' });
      expect(screen.queryByText('Todavía no tienes clases')).not.toBeInTheDocument();
    });

    it('says the list could not be loaded, and keeps the courses', async () => {
      renderPage({
        mySingleClasses: {
          listClasses: vi.fn(async () => ok([SINGLE])),
          roster: vi.fn(async () => ({ ok: false, code: 'NETWORK' })),
        },
      });

      expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar la lista.');
      expect(screen.getByRole('list', { name: 'Lista de la clase' })).toBeInTheDocument();
    });

    it('lets the teacher pick one when the month has several', async () => {
      const other = {
        ...SINGLE, id: 'sc-2', name: 'Bachata sensual', day: '2026-12-29',
      };
      const mySingleClasses = singles([SINGLE, other]);
      renderPage({ mySingleClasses });

      await userEvent.click(await screen.findByRole('button', { name: /Bachata sensual/ }));

      expect(await screen.findByRole('heading', { level: 2, name: 'Bachata sensual' })).toBeInTheDocument();
      expect(mySingleClasses.roster).toHaveBeenCalledWith('sc-2');
    });
  });

  describe('a postponed class (odd/tasks/class-postponements S8)', () => {
    // Wednesday 16 December 19:00 moved to Saturday 19 at 13:00-14:30; the key stays the original.
    const MOVED = {
      courseId: 'c-1', date: '2026-12-16', startsAt: '19:00', endsAt: '20:30', enrolled: 4, absences: 0, makeups: 0, newDate: '2026-12-19', newStartsAt: '13:00', newEndsAt: '14:30',
    };

    it('lists the original day struck and the moved class at its new day, and reads it by the original key', async () => {
      const service = renderPage({
        summaries: [MOVED, CLASS],
        roster: [{
          kind: 'enrolled', name: 'Ana Quispe Mamani', absent: false, postponementMiss: true,
        }, { kind: 'enrolled', name: 'Luis Gómez Ríos', absent: false }],
      });
      const user = userEvent.setup();

      expect(await screen.findByText('Postergada al sábado 19')).toBeInTheDocument();
      const moved = screen.getByRole('button', { name: /Sáb 19 de diciembre · 13:00 a 14:30/ });
      expect(moved).toHaveTextContent('Postergada del miércoles 16');
      expect(moved).toHaveTextContent('Pasada');
      expect(screen.queryByRole('button', { name: /Mié 16 de diciembre/ })).toBeNull();

      await user.click(moved);
      expect(await screen.findByText('Sábado 19 de diciembre de 2026 · 13:00 a 14:30')).toBeInTheDocument();
      expect(screen.getByText('Postergada del miércoles 16.')).toBeInTheDocument();
      expect(service.roster).toHaveBeenLastCalledWith({ courseId: 'c-1', date: '2026-12-16', startsAt: '19:00' });
      const rows = within(screen.getByRole('list', { name: 'Lista de la clase' })).getAllByRole('listitem');
      expect(rows[0]).toHaveTextContent('Ana Quispe MamaniNo vino por la postergación');
      expect(screen.getByText('1 asistió · 0 faltaron · 1 no vino por la postergación')).toBeInTheDocument();
    });
  });
});
