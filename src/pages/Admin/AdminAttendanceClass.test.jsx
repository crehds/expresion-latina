import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import { CATALOG, COURSES, catalogServices } from '../../features/subscriptions/ui/planFixtures.testutil';
import AdminAttendanceClass from './AdminAttendanceClass';

function PersonStub() {
  const { state } = useLocation();
  return <p data-testid="person-state">{JSON.stringify(state?.back ?? null)}</p>;
}

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

// Monday 7 December 2026, 19:00 to 20:30 in Lima (UTC-05:00): it ends at 01:30Z on the 8th.
const PATH = '/admin/attendance/class/c-1/2026-12-07/19:00';
const BEFORE_END = '2026-12-07T23:00:00Z';
const AFTER_END = '2026-12-08T02:00:00Z';

const enrolled = (planId, name, extra = {}) => ({
  kind: 'enrolled',
  planId,
  personId: `p-${planId}`,
  name,
  planKind: 'full',
  planClassCount: null,
  absent: false,
  missed: null,
  ...extra,
});
const MAKEUP = {
  kind: 'makeup',
  planId: 'l-9',
  personId: 'p-9',
  name: 'Marco Ríos Tello',
  planKind: 'partial',
  planClassCount: 4,
  absent: false,
  missed: { date: '2026-12-02', startsAt: '19:00' },
};
const ROSTER = [
  enrolled('l-1', 'Ana Quispe Mamani'),
  enrolled('l-2', 'Rosa Huamán Torres', { planKind: 'partial', planClassCount: 4, absent: true }),
  MAKEUP,
];

// Classes of Salsa in December: 2, 7, 14, 16, 21, 23, 28 and 30 (8 and 9 are holidays).
const plan = (id, extra) => ({
  id, courseId: 'c-1', cycleId: 'y-1', firstClass: null, classCount: null, ...extra,
});
const PLANS = [
  plan('l-1'),
  plan('l-2', { firstClass: '2026-12-02', classCount: 3 }),
  plan('l-9', { firstClass: '2026-12-02', classCount: 3 }),
];

const ok2 = (data) => ({ ok: true, data });
// Salsa with its teacher and room.
const withTeacher = () => {
  const services = catalogServices();
  services.catalog.loadCatalog = vi.fn(async () => ok2({
    ...CATALOG, teachers: [{ id: 't-1', name: 'Valeria Montoya Ríos' }, { id: 't-2', name: 'Lucía Ferrer Ayala' }], rooms: [{ id: 'r-1', name: 'Sala 1' }],
  }));
  services.coursesAdmin.listCourses = vi.fn(async () => ok2(
    COURSES.map((c) => ({ ...c, teacherId: 't-1', roomId: 'r-1' })),
  ));
  services.coursesAdmin.listChangeReasons = vi.fn(async () => ok2([
    { id: 'teacher-health', party: 'teacher', label: 'Salud' },
  ]));
  services.coursesAdmin.listReplacements = vi.fn(async () => ok2([]));
  services.coursesAdmin.saveReplacement = vi.fn(async () => ok2({ id: 'r-9' }));
  services.coursesAdmin.removeReplacement = vi.fn(async () => ok2(null));
  return services;
};

function setup({
  roster = ROSTER, now = AFTER_END, overrides = {}, plans = PLANS, plansRead = undefined,
  entry = PATH, bar = null, replacements = ok([]),
} = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  const courseAttendance = {
    roster: vi.fn(async () => ok(roster)),
    markAbsence: vi.fn(async () => ok()),
    clearAbsence: vi.fn(async () => ok()),
    markPostponementMiss: vi.fn(async () => ok()),
    clearPostponementMiss: vi.fn(async () => ok()),
    postponementOf: vi.fn(async () => ok(null)),
    forPlans: vi.fn(async () => ok({
      absences: [], makeups: [], agreements: [], misses: [],
    })),
    ...overrides,
  };
  const attendance = { listUpcomingConfirmations: vi.fn(async () => ok2([])) };
  const subscriptionsAdmin = {
    listDetails: vi.fn(plansRead ?? (async () => ok2([{ id: 's-1', status: 'confirmed', plans }]))),
  };
  const services = withTeacher();
  services.coursesAdmin.listReplacements = vi.fn(async () => replacements);
  render(
    <BackendContext.Provider
      value={{
        enabled: true,
        services: {
          ...services, courseAttendance, attendance, subscriptionsAdmin,
        },
      }}
    >
      <MemoryRouter initialEntries={[entry]}>
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/attendance/class/:courseId/:date/:startsAt" element={<AdminAttendanceClass />} />
            <Route path="/admin/people/:personId" element={<PersonStub />} />
          </Routes>
        </AdminBarContext.Provider>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return {
    courseAttendance, attendance, coursesAdmin: services.coursesAdmin, user: userEvent.setup(),
  };
}

afterEach(() => vi.useRealTimers());

const markButton = (name) => screen.getByRole('button', { name: `Marcar falta de ${name}` });

describe('AdminAttendanceClass: where the user goes and comes back', () => {
  const ORIGIN = { to: '/admin/attendance?open=2026-12-07', label: 'Volver a asistencia' };

  it('goes back to the page the user came from, with its label', async () => {
    setup({ entry: { pathname: PATH, state: { back: ORIGIN } } });

    expect(await screen.findByRole('link', { name: ORIGIN.label }))
      .toHaveAttribute('href', ORIGIN.to);
  });

  it('falls back to the week with no state, and refuses an external target', async () => {
    setup({ entry: { pathname: PATH, state: { back: { to: '//evil.example', label: 'Fuera' } } } });

    expect(await screen.findByRole('link', { name: 'Asistencia de la semana' }))
      .toHaveAttribute('href', '/admin/attendance');
  });

  it('sends the person file back to this class, search kept', async () => {
    const { user } = setup({ entry: `${PATH}?x=1` });
    await user.click(await screen.findByRole('link', { name: 'Ana Quispe Mamani' }));

    expect(JSON.parse((await screen.findByTestId('person-state')).textContent))
      .toEqual({ to: `${PATH}?x=1`, label: 'Volver a la clase' });
  });
});

describe('AdminAttendanceClass', () => {
  it('lists the class with its enrolled people and the make-ups, by what the roster says', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Salsa · Principiantes' })).toBeInTheDocument();
    const enrolledList = screen.getByRole('region', { name: 'Inscritos' });
    expect(within(enrolledList).getByText('Ana Quispe Mamani')).toBeInTheDocument();
    expect(within(enrolledList).getByText('Parcial · 4 clases')).toBeInTheDocument();
    expect(markButton('Rosa Huamán Torres')).toHaveAttribute('aria-pressed', 'true');
    expect(markButton('Ana Quispe Mamani')).toHaveAttribute('aria-pressed', 'false');
  });

  it('marks an absence only once the class has ended', async () => {
    const { courseAttendance, user } = setup({ now: BEFORE_END });
    await screen.findByRole('heading', { name: 'Salsa · Principiantes' });
    expect(screen.getByText(/^Esta clase aún no ocurre\./)).toHaveAttribute('role', 'status');
    expect(markButton('Ana Quispe Mamani')).toHaveAttribute('aria-disabled', 'true');
    await user.click(markButton('Ana Quispe Mamani'));
    expect(courseAttendance.markAbsence).not.toHaveBeenCalled();
  });

  it('marks and unmarks the absence of a class that ended, and reads the list again', async () => {
    const { courseAttendance, user } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Principiantes' });
    await user.click(markButton('Ana Quispe Mamani'));
    expect(courseAttendance.markAbsence).toHaveBeenCalledWith({ planId: 'l-1', date: '2026-12-07', startsAt: '19:00' });
    await waitFor(() => expect(courseAttendance.roster).toHaveBeenCalledTimes(2));
    await user.click(markButton('Rosa Huamán Torres'));
    expect(courseAttendance.clearAbsence).toHaveBeenCalledWith({ planId: 'l-2', date: '2026-12-07', startsAt: '19:00' });
  });

  it('gives a make-up row no "Faltó" button', async () => {
    setup();
    const makeups = await screen.findByRole('region', { name: 'Recuperan en esta clase' });
    expect(within(makeups).getByText('Marco Ríos Tello')).toBeInTheDocument();
    expect(within(makeups).getByText('recupera el 2 de diciembre')).toBeInTheDocument();
    expect(within(makeups).queryByRole('button')).toBeNull();
  });

  it('says in words that an absence with a make-up cannot be cleared', async () => {
    const { user } = setup({ overrides: { clearAbsence: vi.fn(async () => fail('IN_USE')) } });
    await screen.findByRole('heading', { name: 'Salsa · Principiantes' });
    await user.click(markButton('Rosa Huamán Torres'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esa falta ya tiene una recuperación');
  });

  it('names the class teacher', async () => {
    setup();
    expect(await screen.findByText('Valeria Montoya Ríos')).toBeInTheDocument();
  });

  it('drops the pase libre section and no longer reads the confirmations', async () => {
    const { attendance } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Principiantes' });
    expect(screen.queryByRole('region', { name: 'Pase libre' })).toBeNull();
    expect(attendance.listUpcomingConfirmations).not.toHaveBeenCalled();
  });

  describe('Por terminar su plan', () => {
    it('lists whose plan ends in this class or the next, with the end date', async () => {
      setup();
      const section = await screen.findByRole('region', { name: 'Por terminar su plan' });
      expect(within(section).getByText('1 persona')).toBeInTheDocument();
      expect(within(section).getByText(
        'Su plan termina en esta clase o en la siguiente. Avísales para que renueven.',
      )).toBeInTheDocument();
      expect(within(section).getByText('RH')).toBeInTheDocument();
      expect(within(section).getByText('Rosa Huamán Torres')).toBeInTheDocument();
      expect(within(section).getByText('Parcial · 4 clases · termina el lunes 14 de diciembre'))
        .toBeInTheDocument();
      expect(within(section).queryByText('Ana Quispe Mamani')).toBeNull();
    });

    it('says the plan ends in this class when it is the last one', async () => {
      setup({ plans: [plan('l-1'), plan('l-2', { firstClass: '2026-12-02', classCount: 2 })] });
      const section = await screen.findByRole('region', { name: 'Por terminar su plan' });
      expect(within(section).getByText('Parcial · 4 clases · termina en esta clase')).toBeInTheDocument();
    });

    it('says nobody is about to finish and offers no button', async () => {
      setup({ plans: [plan('l-1'), plan('l-2', { firstClass: '2026-12-02', classCount: 8 })] });
      const section = await screen.findByRole('region', { name: 'Por terminar su plan' });
      expect(within(section).getByText('Nadie está por terminar su plan.')).toBeInTheDocument();
      expect(within(section).queryByRole('button')).toBeNull();
    });

    it('says it could not tell who is finishing when the plans cannot be read', async () => {
      setup({ plansRead: async () => ({ ok: false, code: 'UNKNOWN' }) });
      const section = await screen.findByRole('region', { name: 'Por terminar su plan' });
      expect(within(section).getByRole('alert'))
        .toHaveTextContent('No pudimos saber quién está por terminar su plan.');
      expect(within(section).queryByText('Nadie está por terminar su plan.')).toBeNull();
      expect(within(section).queryByText('0 personas')).toBeNull();
      expect(within(section).queryByRole('button')).toBeNull();
    });

    it('copies the names and says so, or says it could not', async () => {
      const { user } = setup();
      const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      const section = await screen.findByRole('region', { name: 'Por terminar su plan' });
      await user.click(within(section).getByRole('button', { name: 'Copiar nombres de quienes terminan su plan' }));
      expect(writeText).toHaveBeenCalledWith('Rosa Huamán Torres');
      expect(within(section).getByRole('status')).toHaveTextContent('Nombres copiados');
      writeText.mockRejectedValueOnce(new Error('denied'));
      await user.click(within(section).getByRole('button', { name: 'Copiar nombres de quienes terminan su plan' }));
      expect(within(section).getByRole('status'))
        .toHaveTextContent('No pudimos copiar los nombres. Selecciónalos en la lista.');
    });
  });

  it('links every name of the class to the person file', async () => {
    setup();
    await screen.findByRole('heading', { name: 'Salsa · Principiantes' });
    expect(screen.getByRole('link', { name: 'Ana Quispe Mamani' })).toHaveAttribute('href', '/admin/people/p-l-1');
    expect(screen.getAllByRole('link', { name: 'Rosa Huamán Torres' }).map((a) => a.getAttribute('href')))
      .toEqual(['/admin/people/p-l-2', '/admin/people/p-l-2']);
    expect(screen.getByRole('link', { name: 'Marco Ríos Tello' })).toHaveAttribute('href', '/admin/people/p-9');
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminAttendanceClass teacher replacement (odd/tasks/teacher-replacements S3)', () => {
  const REPLACED = {
    id: 'r-1',
    courseId: 'c-1',
    date: '2026-12-07',
    startsAt: '19:00',
    teacherId: 't-2',
    reason: {
      id: null, party: null, label: null, detail: 'Congress',
    },
  };
  const teacherLine = async () => (await screen.findByText('Valeria Montoya Ríos')).closest('p');

  it('names who replaced the titular in a class that already happened, not another date', async () => {
    setup({ replacements: ok([{ ...REPLACED, id: 'r-2', date: '2026-12-14' }, REPLACED]) });
    const line = await teacherLine();
    await waitFor(() => expect(line).toHaveTextContent('Reemplazo'));
    expect(line).toHaveTextContent('La dicta Lucía Ferrer Ayala');
    // Where to record an agreement once the class is no longer among the next ones.
    expect(within(line).getByRole('link', { name: 'Acuerdos' }))
      .toHaveAttribute('href', '/admin/courses/c-1?acuerdos=2026-12-07T19:00');
    expect(within(line).getByRole('button', { name: 'Reemplazo de profesor' })).toBeInTheDocument();
  });

  it('records a replacement for this class from the other teachers, then reads it again', async () => {
    const { user, coursesAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Reemplazo de profesor' }));
    const form = screen.getByRole('form', { name: 'Reemplazo de profesor' });
    expect(form).toHaveTextContent('Titular: Valeria Montoya Ríos');
    expect(within(form).queryByRole('option', { name: 'Valeria Montoya Ríos' })).not.toBeInTheDocument();
    expect(within(form).queryByRole('button', { name: 'Quitar reemplazo' })).not.toBeInTheDocument();
    await user.selectOptions(within(form).getByLabelText(/La dicta/), 'Lucía Ferrer Ayala');
    await waitFor(() => expect(within(form).getByLabelText('Motivo')).toBeEnabled());
    await user.selectOptions(within(form).getByLabelText('Motivo'), 'Salud');
    await user.click(within(form).getByRole('button', { name: 'Guardar reemplazo' }));
    await waitFor(() => expect(coursesAdmin.saveReplacement).toHaveBeenCalledWith({
      courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', teacherId: 't-2', reasonId: 'teacher-health', detail: null,
    }));
    await waitFor(() => expect(coursesAdmin.listReplacements).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('form', { name: 'Reemplazo de profesor' })).not.toBeInTheDocument();
  });

  it('removes the replacement of this class', async () => {
    const { user, coursesAdmin } = setup({ replacements: ok([REPLACED]) });
    await waitFor(async () => expect(await teacherLine()).toHaveTextContent('La dicta'));
    await user.click(screen.getByRole('button', { name: 'Reemplazo de profesor' }));
    await user.click(screen.getByRole('button', { name: 'Quitar reemplazo' }));
    await waitFor(() => expect(coursesAdmin.removeReplacement).toHaveBeenCalledWith('r-1'));
  });

  it('shows no replacement state or button while the replacements cannot be read', async () => {
    const { coursesAdmin } = setup({ replacements: fail('NETWORK') });
    const line = await teacherLine();
    await waitFor(() => expect(coursesAdmin.listReplacements).toHaveBeenCalled());
    expect(line).toHaveTextContent(/^Valeria Montoya Ríos$/);
    expect(screen.queryByRole('button', { name: 'Reemplazo de profesor' })).not.toBeInTheDocument();
  });
});

describe('AdminAttendanceClass on a phone', () => {
  it('puts the way back to the week and the name of the class in the top bar', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    setup({ bar });

    expect(await within(bar).findByRole('heading', { level: 1, name: 'Salsa · Principiantes' })).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Asistencia de la semana' })).toHaveAttribute('href', '/admin/attendance');
    const page = screen.getByRole('region', { name: 'Salsa · Principiantes' });
    expect(within(page).queryByRole('link', { name: 'Asistencia de la semana' })).not.toBeInTheDocument();
    expect(within(page).queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });
});

describe('AdminAttendanceClass: a postponed class (odd/tasks/class-postponements S2-S4, S7)', () => {
  // Wednesday 16 December 19:00 moved to Saturday 19 at 13:00-14:30 (Lima: ends 19:30Z).
  const MOVED_PATH = '/admin/attendance/class/c-1/2026-12-16/19:00';
  const MOVED = {
    id: 'q-1', newDate: '2026-12-19', newStartsAt: '13:00', newEndsAt: '14:30',
  };
  const AFTER_MOVED = '2026-12-19T20:00:00Z';
  const BEFORE_MOVED = '2026-12-18T20:00:00Z';
  const moved = (overrides = {}) => ({
    postponementOf: vi.fn(async () => ok(MOVED)), ...overrides,
  });
  const roster = [
    enrolled('l-1', 'Ana Quispe Mamani', { postponementMiss: true }),
    enrolled('l-3', 'Luis Gómez Ríos', { postponementMiss: false }),
  ];
  const missButton = (name) => screen.getByRole('button', { name: `Marcar que ${name} no vino por la postergación` });

  it('opens at the new date and time, with its chips, the note and the link to the agreements', async () => {
    setup({
      entry: MOVED_PATH, roster, now: AFTER_MOVED, overrides: moved(),
    });

    expect(await screen.findByText('sábado, 19 de diciembre de 2026 · 13:00 a 14:30')).toBeInTheDocument();
    expect(screen.getByText('Ya ocurrió')).toBeInTheDocument();
    expect(screen.getByText('Postergada del miércoles 16')).toBeInTheDocument();
    expect(screen.getByText('1 no vino por la postergación')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('Es la clase del miércoles 16 de diciembre, postergada: para todos cuenta como una clase de su plan.');
    expect(screen.getByRole('link', { name: 'Registrar acuerdos' }))
      .toHaveAttribute('href', '/admin/courses/c-1?acuerdos=2026-12-16T19:00');
    expect(screen.getByText('Quien no tiene «Faltó» ni «Por la postergación» cuenta como asistió.')).toBeInTheDocument();
  });

  it('shows the mark of who did not come, "Por registrar acuerdo" until they have one', async () => {
    const { courseAttendance } = setup({
      entry: MOVED_PATH, roster, now: AFTER_MOVED, overrides: moved(),
    });

    const list = await screen.findByRole('region', { name: 'Inscritos' });
    expect(within(list).getByText('No vino por la postergación')).toBeInTheDocument();
    expect(within(list).getByText('Por registrar acuerdo')).toBeInTheDocument();
    expect(missButton('Ana Quispe Mamani')).toHaveAttribute('aria-pressed', 'true');
    expect(missButton('Luis Gómez Ríos')).toHaveAttribute('aria-pressed', 'false');
    expect(courseAttendance.forPlans).toHaveBeenCalledWith(['l-1']);
  });

  it('hides "Por registrar acuerdo" once the postponement has an agreement for that plan', async () => {
    setup({
      entry: MOVED_PATH,
      roster,
      now: AFTER_MOVED,
      overrides: moved({
        forPlans: vi.fn(async () => ok({
          absences: [], makeups: [], misses: [], agreements: [{ planId: 'l-1', postponementId: 'q-1' }],
        })),
      }),
    });

    await screen.findByText('No vino por la postergación');
    expect(screen.queryByText('Por registrar acuerdo')).toBeNull();
  });

  it('marks and clears "Por la postergación" for the original key, and reads the list again', async () => {
    const { courseAttendance, user } = setup({
      entry: MOVED_PATH, roster, now: AFTER_MOVED, overrides: moved(),
    });
    await screen.findByRole('region', { name: 'Inscritos' });

    await user.click(missButton('Luis Gómez Ríos'));
    expect(courseAttendance.markPostponementMiss).toHaveBeenCalledWith({ planId: 'l-3', date: '2026-12-16', startsAt: '19:00' });
    await waitFor(() => expect(courseAttendance.roster).toHaveBeenCalledTimes(2));
    await user.click(missButton('Ana Quispe Mamani'));
    expect(courseAttendance.clearPostponementMiss).toHaveBeenCalledWith({ planId: 'l-1', date: '2026-12-16', startsAt: '19:00' });
  });

  it('marks only after the moved class ended, not after the original one', async () => {
    const { courseAttendance, user } = setup({
      entry: MOVED_PATH, roster, now: BEFORE_MOVED, overrides: moved(),
    });
    await screen.findByRole('region', { name: 'Inscritos' });

    expect(missButton('Luis Gómez Ríos')).toHaveAttribute('aria-disabled', 'true');
    await user.click(missButton('Luis Gómez Ríos'));
    expect(courseAttendance.markPostponementMiss).not.toHaveBeenCalled();
  });

  it('says in words why a mark was refused', async () => {
    const { user } = setup({
      entry: MOVED_PATH,
      roster,
      now: AFTER_MOVED,
      overrides: moved({ markPostponementMiss: vi.fn(async () => fail('INVALID')) }),
    });
    await screen.findByRole('region', { name: 'Inscritos' });

    await user.click(missButton('Luis Gómez Ríos'));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se puede marcar: la clase postergada no terminó');
  });

  it('offers no postponement mark on a class that was not moved', async () => {
    setup();
    await screen.findByRole('heading', { name: 'Salsa · Principiantes' });

    expect(screen.queryByRole('button', { name: /no vino por la postergación/ })).toBeNull();
    expect(screen.queryByText(/postergada/i)).toBeNull();
  });
});
