import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminCourseDetail from './AdminCourseDetail';

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });
const slotRow = (id, weekday, cycleId = 'y-1', start = '19:00:00', end = '20:30:00') => ({
  id, cycle_id: cycleId, weekday, starts_at: start, ends_at: end,
});

const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  teachers: [{ id: 't-1', name: 'Ana Pérez' }, { id: 't-2', name: 'Luis Soto' }],
  teacherGenres: [],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  holidays: [],
  courses: [],
  courseCycles: [],
  cycleSlots: [
    slotRow('s-1', 1), slotRow('s-2', 3), slotRow('s-3', 5),
    slotRow('s-4', 1, 'y-2'), slotRow('s-5', 3, 'y-2'), slotRow('s-6', 5, 'y-2'),
  ],
};
const COURSE = {
  id: 'c-1',
  genreId: 'salsa',
  teacherId: 't-1',
  roomId: 'sala-1',
  level: 'Básico',
  note: null,
  coursePrice: 240,
  startsOn: '2026-11-02',
  endsOn: null,
};
const NOVEMBER = {
  id: 'y-1', courseId: 'c-1', startsOn: '2026-11-02', endsOn: '2026-11-30', monthlyPrice: 120,
};
const DECEMBER = {
  id: 'y-2', courseId: 'c-1', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 130,
};

const REASONS = [
  { id: 'teacher-health', party: 'teacher', label: 'Salud' },
  { id: 'teacher-personal', party: 'teacher', label: 'Personal' },
  { id: 'academy-maintenance', party: 'academy', label: 'Mantenimiento del local' },
  { id: 'external-strike', party: 'external', label: 'Paro' },
  { id: 'other', party: 'other', label: 'Otro motivo' },
];

// The reason list is read when a form opens, so wait for it before choosing.
const pickReason = async (user, form, label = 'Personal') => {
  const select = within(form).getByLabelText('Motivo');
  await waitFor(() => expect(select).toBeEnabled());
  await user.selectOptions(select, label);
};

function setup({
  catalog = CATALOG, courses = [COURSE], cycles = [NOVEMBER], admin = {}, path = '/admin/courses/c-1',
  bar = null, students = null,
} = {}) {
  const coursesAdmin = {
    listChangeReasons: vi.fn(async () => ok(REASONS)),
    listCourses: vi.fn(async () => ok(courses)),
    createCourse: vi.fn(async () => ok({ id: 'c-9' })),
    updateCourse: vi.fn(async () => ok()),
    removeCourse: vi.fn(async () => ok()),
    saveSlots: vi.fn(async () => ok()),
    listCycles: vi.fn(async () => ok(cycles)),
    createCycle: vi.fn(async () => ok({ id: 'y-9' })),
    updateCycle: vi.fn(async () => ok()),
    removeCycle: vi.fn(async () => ok()),
    listCancellations: vi.fn(async () => ok([])),
    cancelClassDate: vi.fn(async () => ok({ id: 'x-9' })),
    restoreClassDate: vi.fn(async () => ok()),
    listReplacements: vi.fn(async () => ok([])),
    saveReplacement: vi.fn(async () => ok({ id: 'r-9' })),
    removeReplacement: vi.fn(async () => ok()),
    listAgreements: vi.fn(async () => ok([])),
    recordAgreement: vi.fn(async () => ok('g-9')),
    removeAgreement: vi.fn(async () => ok()),
    listPostponements: vi.fn(async () => ok([])),
    listPostponementMisses: vi.fn(async () => ok([])),
    postponementClashes: vi.fn(async () => ok([])),
    postponeClass: vi.fn(async () => ok({ id: 'm-9' })),
    repostponeClass: vi.fn(async () => ok()),
    undoPostponement: vi.fn(async () => ok()),
    recordPostponementAgreement: vi.fn(async () => ok({ id: 'g-9' })),
    recordReplacementAgreement: vi.fn(async () => ok({ id: 'g-9' })),
    ...admin,
  };
  const services = {
    catalog: { loadCatalog: vi.fn(async () => ok(catalog)) },
    coursesAdmin,
    // The confirmed subscriptions with their plans (`students`), for who a cancel affects.
    ...(students ? {
      subscriptionsAdmin: {
        list: vi.fn(async () => ok(students.map((s) => ({
          id: s.id, personFullName: s.name, status: s.status ?? 'confirmed',
        })))),
        listDetails: vi.fn(async () => ok(students.map((s) => ({
          id: s.id, status: s.status ?? 'confirmed', plans: s.plans,
        })))),
      },
    } : {}),
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={[path]}>
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/courses/:courseId" element={<AdminCourseDetail />} />
            <Route path="/admin/courses" element={<p>Lista de cursos</p>} />
          </Routes>
        </AdminBarContext.Provider>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return { coursesAdmin, user: userEvent.setup() };
}

const type = (label, value) => fireEvent.change(
  screen.getByLabelText(label),
  { target: { value } },
);
const section = (name) => screen.getByRole('region', { name });

beforeEach(() => {
  // Only the clock: timers stay real so waitFor and userEvent keep working.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-29T15:00:00Z') });
});
afterEach(() => vi.useRealTimers());

describe('AdminCourseDetail: where "Volver" goes', () => {
  it('returns to the page the user came from, with its search', async () => {
    setup({
      path: {
        pathname: '/admin/courses/c-1',
        state: { back: { to: '/admin/courses?view=focus&value=Salsa', label: 'Volver a cursos' } },
      },
    });
    const link = await screen.findByRole('link', { name: 'Volver a cursos' });

    expect(link).toHaveAttribute('href', '/admin/courses?view=focus&value=Salsa');
  });

  it('uses the origin label when it differs', async () => {
    setup({
      path: {
        pathname: '/admin/courses/c-1',
        state: { back: { to: '/admin/attendance', label: 'Volver a asistencia' } },
      },
    });

    expect(await screen.findByRole('link', { name: 'Volver a asistencia' }))
      .toHaveAttribute('href', '/admin/attendance');
  });

  it('falls back to the list with no state, and refuses an external target', async () => {
    setup({
      path: { pathname: '/admin/courses/c-1', state: { back: { to: '//evil.example', label: 'Fuera' } } },
    });

    expect(await screen.findByRole('link', { name: 'Volver a cursos' }))
      .toHaveAttribute('href', '/admin/courses');
  });
});

describe('AdminCourseDetail', () => {
  it('shows the course name, its identity and a link back to the list', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Salsa · Básico' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a cursos' })).toHaveAttribute('href', '/admin/courses');
    const data = section('Datos');
    expect(within(data).getByLabelText('Género')).toHaveValue('salsa');
    expect(within(data).getByLabelText('Profesor')).toHaveValue('t-1');
    expect(within(data).getByLabelText('Sala')).toHaveValue('sala-1');
    expect(within(data).getByLabelText('Nivel (opcional)')).toHaveValue('Básico');
    expect(within(data).getByLabelText('Fin del curso (opcional)')).toHaveValue('');
    expect(within(data).getByLabelText('Precio del curso completo en soles (opcional)')).toHaveValue(240);
  });

  it('edits no schedule at the course level (D6)', async () => {
    setup();
    const data = await screen.findByRole('region', { name: 'Datos' });
    expect(screen.queryByRole('region', { name: 'Horarios' })).not.toBeInTheDocument();
    expect(within(data).queryByLabelText('Desde')).not.toBeInTheDocument();
    expect(within(data).queryByLabelText('Mensualidad en soles (opcional)')).not.toBeInTheDocument();
  });

  it('says so when the course does not exist, and links back', async () => {
    setup({ path: '/admin/courses/zzz' });
    expect(await screen.findByText('No encontramos este curso.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a cursos' })).toBeInTheDocument();
  });

  it('shows a loading message first and an error when the load fails', async () => {
    setup({ admin: { listCycles: vi.fn(async () => fail('NETWORK')) } });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando');
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar');
  });
});

describe('AdminCourseDetail identity', () => {
  it('saves the identity, the course end and the course price with one button', async () => {
    const { user, coursesAdmin } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    type('Nivel (opcional)', 'Intermedio');
    type('Fin del curso (opcional)', '2027-01-31');
    type('Precio del curso completo en soles (opcional)', '300');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(coursesAdmin.updateCourse).toHaveBeenCalledWith('c-1', {
      genreId: 'salsa',
      teacherId: 't-1',
      roomId: 'sala-1',
      level: 'Intermedio',
      note: null,
      coursePrice: 300,
      startsOn: '2026-11-02',
      endsOn: '2027-01-31',
    }));
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
    expect(coursesAdmin.saveSlots).not.toHaveBeenCalled();
  });

  it('refuses a missing genre, a long level, an end before the start and a negative price', async () => {
    const { user, coursesAdmin } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    await user.selectOptions(screen.getByLabelText('Género'), '');
    type('Nivel (opcional)', 'x'.repeat(61));
    type('Fin del curso (opcional)', '2026-11-01');
    type('Precio del curso completo en soles (opcional)', '-1');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(screen.getByText('Elige un género.')).toBeInTheDocument();
    expect(screen.getByText('El nivel admite hasta 60 caracteres.')).toBeInTheDocument();
    expect(screen.getByText('El fin no puede ser antes del inicio.')).toBeInTheDocument();
    expect(screen.getByText('El precio del curso no puede ser negativo.')).toBeInTheDocument();
    expect(coursesAdmin.updateCourse).not.toHaveBeenCalled();
  });

  it('shows the fixed message of a failed save', async () => {
    const { user } = setup({ admin: { updateCourse: vi.fn(async () => fail('FORBIDDEN')) } });
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso');
  });
});

const CANCELLED_NEXT = {
  id: 'x-9', courseId: 'c-1', date: '2026-12-02', startsAt: '19:00', reason: null,
};

const MOVED_NEXT = {
  id: 'p-9',
  courseId: 'c-1',
  date: '2026-12-02',
  startsAt: '19:00',
  newDate: '2026-12-05',
  newStartsAt: '13:00',
  newEndsAt: '14:30',
  reason: null,
};

describe('AdminCourseDetail summary', () => {
  it('counts the classes of the current month and says the next class', async () => {
    vi.setSystemTime(new Date('2026-12-02T15:00:00Z')); // Wed 2 Dec 10:00 in Lima
    setup({ cycles: [NOVEMBER, DECEMBER] });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    expect(await within(summary).findByText('Diciembre de 2026: 13 clases')).toBeInTheDocument();
    expect(summary).toHaveTextContent('Del 1 de diciembre de 2026 al 31 de diciembre de 2026');
    expect(summary).toHaveTextContent('Próxima clase');
    expect(summary).toHaveTextContent('2 de diciembre de 2026, 19:00');
  });

  it('skips a cancelled class when it says the next one', async () => {
    vi.setSystemTime(new Date('2026-12-02T12:00:00Z')); // Wed 2 Dec 07:00 in Lima, before the 19:00 class
    setup({
      cycles: [NOVEMBER, DECEMBER],
      admin: { listCancellations: vi.fn(async () => ok([{ ...CANCELLED_NEXT }])) },
    });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    await waitFor(() => expect(summary).toHaveTextContent('4 de diciembre de 2026, 19:00'));
    expect(summary).not.toHaveTextContent('2 de diciembre de 2026, 19:00');
  });

  it('says a postponed next class at its new date and time', async () => {
    vi.setSystemTime(new Date('2026-12-02T12:00:00Z')); // Wed 2 Dec 07:00 in Lima, before the 19:00 class
    setup({
      cycles: [NOVEMBER, DECEMBER],
      admin: {
        listPostponements: vi.fn(async () => ok([{ ...MOVED_NEXT, newDate: '2026-12-05' }])),
      },
    });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    await waitFor(() => expect(summary).toHaveTextContent('4 de diciembre de 2026, 19:00'));
    expect(summary).not.toHaveTextContent('2 de diciembre de 2026, 19:00');
  });

  it('says the moved class when it comes before the next regular one', async () => {
    vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
    setup({
      cycles: [NOVEMBER, DECEMBER],
      admin: {
        listPostponements: vi.fn(async () => ok([{ ...MOVED_NEXT, newDate: '2026-12-03' }])),
      },
    });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    await waitFor(() => expect(summary).toHaveTextContent('3 de diciembre de 2026, 13:00'));
  });

  it('subtracts a holiday from the count and lists it', async () => {
    vi.setSystemTime(new Date('2026-12-02T15:00:00Z'));
    setup({
      catalog: { ...CATALOG, holidays: [{ day: '2026-12-25', name: 'Navidad' }] },
      cycles: [DECEMBER],
    });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    expect(await within(summary).findByText(/12 clases/)).toBeInTheDocument();
    expect(summary).toHaveTextContent('Navidad');
  });

  it('reads an open cycle and finds its next class', async () => {
    setup({ cycles: [{ ...NOVEMBER, endsOn: null }] });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    expect(await within(summary).findByText('Noviembre de 2026: 13 clases')).toBeInTheDocument();
    expect(summary).toHaveTextContent('Desde el 2 de noviembre de 2026, sin fin');
    expect(summary).toHaveTextContent('30 de noviembre de 2026, 19:00');
  });

  it('says there is no class ahead when the course has no cycle', async () => {
    setup({ cycles: [] });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    expect(await within(summary).findByText('Este curso no tiene un ciclo vigente.')).toBeInTheDocument();
    expect(summary).toHaveTextContent('No hay una próxima clase.');
  });
});

describe('AdminCourseDetail cycles', () => {
  const cyclesSection = () => section('Ciclos');
  const form = () => screen.getByRole('form', { name: 'Ciclo' });
  const save = (user) => user.click(within(form()).getByRole('button', { name: 'Guardar' }));

  it('shows each cycle month by month: classes, monthly price, days and times, holidays (D5)', async () => {
    setup({
      catalog: { ...CATALOG, holidays: [{ day: '2026-12-25', name: 'Navidad' }] },
      cycles: [{ ...NOVEMBER, endsOn: '2026-12-31' }],
    });
    const november = await screen.findByRole('row', { name: /Noviembre de 2026/ });
    expect(within(november).getByText('13 clases')).toBeInTheDocument();
    expect(within(november).getByText('S/ 120.00')).toBeInTheDocument();
    expect(within(november).getByText('Lun, Mié y Vie 19:00-20:30')).toBeInTheDocument();
    const december = screen.getByRole('row', { name: /Diciembre de 2026/ });
    expect(within(december).getByText('12 clases')).toBeInTheDocument();
    expect(within(december).getByText(/Navidad/)).toBeInTheDocument();
    expect(within(cyclesSection()).getByText('Del 2 de noviembre de 2026 al 31 de diciembre de 2026')).toBeInTheDocument();
  });

  it('shows an open cycle up to the current month', async () => {
    setup({ cycles: [{ ...NOVEMBER, startsOn: '2026-10-05', endsOn: null }] });
    expect(await screen.findByRole('row', { name: /Octubre de 2026/ })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Noviembre de 2026/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Diciembre de 2026/ })).not.toBeInTheDocument();
    expect(within(cyclesSection()).getByText('Desde el 5 de octubre de 2026, sin fin')).toBeInTheDocument();
  });

  it('proposes the next cycle with the schedule and price of the last one, counts live and saves', async () => {
    const { user, coursesAdmin } = setup({ cycles: [NOVEMBER] });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('Fin del ciclo (opcional)')).toHaveValue('2026-12-31');
    expect(screen.getByLabelText('Mensualidad en soles (opcional)')).toHaveValue(120);
    expect(within(form()).getByRole('checkbox', { name: 'Vie' })).toBeChecked();
    expect(within(form()).getByLabelText('Desde')).toHaveValue('19:00');
    expect(within(form()).getByRole('status')).toHaveTextContent('Diciembre de 2026: 13 clases');
    type('Inicio del ciclo', '2026-12-03'); // drops Wed 2
    expect(within(form()).getByRole('status')).toHaveTextContent('Diciembre de 2026: 12 clases');
    await save(user);
    await waitFor(() => expect(coursesAdmin.createCycle).toHaveBeenCalledWith('c-1', {
      startsOn: '2026-12-03',
      endsOn: '2026-12-31',
      monthlyPrice: 120,
      slots: [
        { weekday: 1, startsAt: '19:00', endsAt: '20:30' },
        { weekday: 3, startsAt: '19:00', endsAt: '20:30' },
        { weekday: 5, startsAt: '19:00', endsAt: '20:30' },
      ],
    }));
    expect(screen.queryByRole('form', { name: 'Ciclo' })).not.toBeInTheDocument();
  });

  it('says an open last cycle must be closed before adding another', async () => {
    const { user, coursesAdmin } = setup({ cycles: [{ ...NOVEMBER, endsOn: null }] });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(within(cyclesSection()).getByRole('status')).toHaveTextContent('Ponle un fin al ciclo abierto antes de agregar otro.');
    expect(screen.queryByRole('form', { name: 'Ciclo' })).not.toBeInTheDocument();
    expect(coursesAdmin.createCycle).not.toHaveBeenCalled();
  });

  it('proposes a first cycle from the course start when there is none', async () => {
    const { user } = setup({ cycles: [] });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('2026-11-02');
    expect(screen.getByLabelText('Fin del ciclo (opcional)')).toHaveValue('2026-11-30');
    expect(within(form()).getByRole('checkbox', { name: 'Lun' })).not.toBeChecked();
  });

  it('edits the dates, price and slots of a cycle, keeping the slot ids (D6)', async () => {
    const { user, coursesAdmin } = setup({ cycles: [NOVEMBER, DECEMBER] });
    await user.click(await screen.findByRole('button', { name: 'Editar ciclo del 1 de diciembre de 2026' }));
    expect(screen.getByLabelText('Mensualidad en soles (opcional)')).toHaveValue(130);
    type('Fin del ciclo (opcional)', '2026-12-20');
    type('Mensualidad en soles (opcional)', '140');
    await user.click(within(form()).getByRole('checkbox', { name: 'Vie' }));
    await user.click(within(form()).getByRole('checkbox', { name: 'Mar' }));
    type('Hasta', '21:00');
    await save(user);
    await waitFor(() => expect(coursesAdmin.saveSlots).toHaveBeenCalledWith('y-2', [
      {
        id: 's-4', weekday: 1, startsAt: '19:00', endsAt: '21:00',
      },
      { weekday: 2, startsAt: '19:00', endsAt: '21:00' },
      {
        id: 's-5', weekday: 3, startsAt: '19:00', endsAt: '21:00',
      },
    ]));
    expect(coursesAdmin.updateCycle).toHaveBeenCalledWith('y-2', {
      startsOn: '2026-12-01', endsOn: '2026-12-20', monthlyPrice: 140,
    });
  });

  it('leaves a cycle open when its end is cleared', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER] });
    await user.click(await screen.findByRole('button', { name: 'Editar ciclo del 1 de diciembre de 2026' }));
    type('Fin del ciclo (opcional)', '');
    await save(user);
    await waitFor(() => expect(coursesAdmin.updateCycle).toHaveBeenCalledWith('y-2', {
      startsOn: '2026-12-01', endsOn: null, monthlyPrice: 130,
    }));
  });

  it('adds a time range inside a cycle and removes one', async () => {
    const { user, coursesAdmin } = setup({ cycles: [NOVEMBER] });
    await user.click(await screen.findByRole('button', { name: 'Editar ciclo del 2 de noviembre de 2026' }));
    await user.click(within(form()).getByRole('button', { name: 'Agregar rango' }));
    const groups = within(form()).getAllByRole('group', { name: 'Días' });
    expect(groups).toHaveLength(2);
    await user.click(within(groups[1]).getByRole('checkbox', { name: 'Sáb' }));
    fireEvent.change(within(form()).getAllByLabelText('Desde')[1], { target: { value: '10:00' } });
    fireEvent.change(within(form()).getAllByLabelText('Hasta')[1], { target: { value: '11:00' } });
    await user.click(within(form()).getAllByRole('button', { name: 'Quitar rango' })[0]);
    expect(within(form()).getAllByRole('group', { name: 'Días' })).toHaveLength(1);
    await save(user);
    await waitFor(() => expect(coursesAdmin.saveSlots).toHaveBeenCalledWith('y-1', [
      { weekday: 6, startsAt: '10:00', endsAt: '11:00' },
    ]));
  });

  it('refuses a range with no day, an end before the start, a repeated day and start, and no range', async () => {
    const { user, coursesAdmin } = setup({ cycles: [NOVEMBER] });
    await user.click(await screen.findByRole('button', { name: 'Editar ciclo del 2 de noviembre de 2026' }));
    await user.click(within(form()).getByRole('button', { name: 'Agregar rango' }));
    await save(user);
    expect(within(form()).getByText('Elige al menos un día.')).toBeInTheDocument();
    expect(within(form()).getByText('La hora de fin va después de la de inicio.')).toBeInTheDocument();
    const second = within(form()).getAllByRole('group', { name: 'Días' })[1];
    await user.click(within(second).getByRole('checkbox', { name: 'Lun' }));
    fireEvent.change(within(form()).getAllByLabelText('Desde')[1], { target: { value: '19:00' } });
    fireEvent.change(within(form()).getAllByLabelText('Hasta')[1], { target: { value: '20:00' } });
    await save(user);
    expect(within(form()).getByText('Este día y hora de inicio ya están en otro rango.')).toBeInTheDocument();
    await user.click(within(form()).getAllByRole('button', { name: 'Quitar rango' })[1]);
    await user.click(within(form()).getByRole('button', { name: 'Quitar rango' }));
    type('Fin del ciclo (opcional)', '2026-11-01');
    await save(user);
    expect(within(form()).getByText('Agrega al menos un rango de horario.')).toBeInTheDocument();
    expect(within(form()).getByText('El fin no puede ser antes del inicio.')).toBeInTheDocument();
    expect(coursesAdmin.updateCycle).not.toHaveBeenCalled();
    expect(coursesAdmin.saveSlots).not.toHaveBeenCalled();
  });

  it('warns about a clash with another course in the same room without blocking the save', async () => {
    const other = {
      ...COURSE, id: 'c-2', genreId: 'bachata', level: null,
    };
    const { user, coursesAdmin } = setup({
      catalog: { ...CATALOG, cycleSlots: [...CATALOG.cycleSlots, slotRow('s-9', 1, 'y-9', '20:00:00', '21:00:00')] },
      courses: [COURSE, other],
      cycles: [NOVEMBER, {
        id: 'y-9', courseId: 'c-2', startsOn: '2026-11-16', endsOn: null, monthlyPrice: null,
      }],
    });
    await user.click(await screen.findByRole('button', { name: 'Editar ciclo del 2 de noviembre de 2026' }));
    expect(within(form()).getByText(/Se cruza con otro curso en la misma sala/)).toBeInTheDocument();
    expect(within(form()).getByText('Bachata, Lunes 19:00-20:30')).toBeInTheDocument();
    await save(user);
    await waitFor(() => expect(coursesAdmin.updateCycle).toHaveBeenCalled());
  });

  it('warns about the holidays inside the cycle being typed', async () => {
    const { user } = setup({ catalog: { ...CATALOG, holidays: [{ day: '2026-12-08', name: 'Inmaculada' }] } });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(within(form()).getByRole('status')).toHaveTextContent('Feriados en el ciclo: 8 de diciembre de 2026 (Inmaculada)');
  });

  it('says a cycle crosses another one of the course', async () => {
    const { user } = setup({ admin: { createCycle: vi.fn(async () => fail('OVERLAP')) } });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    await save(user);
    expect(await within(form()).findByRole('alert')).toHaveTextContent('Ese horario se cruza con otro ciclo de este curso o con un alquiler de la sala.');
  });

  it('deletes a cycle only after a confirmation', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER] });
    const button = await screen.findByRole('button', { name: 'Eliminar ciclo del 1 de diciembre de 2026' });
    await user.click(button);
    expect(coursesAdmin.removeCycle).not.toHaveBeenCalled();
    await user.click(button);
    await waitFor(() => expect(coursesAdmin.removeCycle).toHaveBeenCalledWith('y-2'));
    confirm.mockRestore();
  });
});

describe('AdminCourseDetail lock (S9)', () => {
  const locked = (detail) => ({ ok: false, code: 'IN_USE', detail });

  it('says why a sold cycle cannot be deleted, and disables its Editar and Eliminar', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user, coursesAdmin } = setup({
      cycles: [DECEMBER, NOVEMBER],
      admin: { removeCycle: vi.fn(async () => locked({ confirmed: 2, pending: 0 })) },
    });
    await user.click(await screen.findByRole('button', { name: 'Eliminar ciclo del 1 de diciembre de 2026' }));
    expect(await screen.findByText('Tiene 2 suscripciones confirmadas: no se puede editar ni eliminar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar ciclo del 1 de diciembre de 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Editar ciclo del 1 de diciembre de 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Editar ciclo del 2 de noviembre de 2026' })).toBeEnabled();
    expect(coursesAdmin.removeCycle).toHaveBeenCalledTimes(1);
    window.confirm.mockRestore();
  });

  it('closes the cycle panel and shows the lock when saving a sold cycle is refused', async () => {
    const { user } = setup({
      cycles: [DECEMBER],
      admin: { updateCycle: vi.fn(async () => locked({ confirmed: 1, pending: 1 })) },
    });
    await user.click(await screen.findByRole('button', { name: 'Editar ciclo del 1 de diciembre de 2026' }));
    await user.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Tiene 1 suscripción confirmada: no se puede editar ni eliminar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar ciclo del 1 de diciembre de 2026' })).toBeDisabled();
  });

  it('says a cycle with only pending requests has them', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user } = setup({
      cycles: [DECEMBER],
      admin: { removeCycle: vi.fn(async () => locked({ confirmed: 0, pending: 3 })) },
    });
    await user.click(await screen.findByRole('button', { name: 'Eliminar ciclo del 1 de diciembre de 2026' }));
    expect(await screen.findByText('Tiene 3 solicitudes pendientes: no se puede editar ni eliminar')).toBeInTheDocument();
    window.confirm.mockRestore();
  });

  it('keeps the course page when a course with subscriptions is refused, and disables Eliminar curso', async () => {
    const removeCourse = vi.fn(async () => locked({ subscriptions: 2 }));
    const { user } = setup({ admin: { removeCourse } });
    await user.click(await screen.findByRole('button', { name: 'Eliminar curso' }));
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    expect(await screen.findByText('Tiene 2 suscripciones: no se puede eliminar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar curso' })).toBeDisabled();
    expect(screen.queryByText('Lista de cursos')).not.toBeInTheDocument();
  });

  it('says a course in packages cannot be deleted', async () => {
    const { user } = setup({ admin: { removeCourse: vi.fn(async () => locked({ packages: 1 })) } });
    await user.click(await screen.findByRole('button', { name: 'Eliminar curso' }));
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    expect(await screen.findByText('Está en 1 paquete: no se puede eliminar')).toBeInTheDocument();
  });

  it('shows the lock when saving the identity of a course is refused with counts', async () => {
    const updateCourse = vi.fn(async () => locked({ subscriptions: 2 }));
    const { user } = setup({ admin: { updateCourse } });
    await user.click(await screen.findByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tiene 2 suscripciones: no se puede eliminar');
  });
});

describe('AdminCourseDetail delete', () => {
  it('asks first, then deletes the course and goes back to the list', async () => {
    const { user, coursesAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Eliminar curso' }));
    expect(screen.getByText('Se eliminarán también sus horarios y sus ciclos. ¿Eliminar este curso?')).toBeInTheDocument();
    expect(coursesAdmin.removeCourse).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(coursesAdmin.removeCourse).toHaveBeenCalledWith('c-1'));
    expect(await screen.findByText('Lista de cursos')).toBeInTheDocument();
  });

  it('stays and shows the message when the delete fails', async () => {
    const { user } = setup({ admin: { removeCourse: vi.fn(async () => fail('NOT_FOUND')) } });
    await user.click(await screen.findByRole('button', { name: 'Eliminar curso' }));
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos ese registro');
    expect(screen.queryByText('Lista de cursos')).not.toBeInTheDocument();
  });
});

describe('AdminCourseDetail layout (odd/tasks/admin-polish)', () => {
  it('saves the Datos from a button inside the Datos card (S3)', async () => {
    setup();
    const data = await screen.findByRole('region', { name: 'Datos' });
    expect(within(data).getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Resumen' })).toBeInTheDocument();
  });

  it('shows the course start in Datos, from the first cycle and not editable (S2)', async () => {
    setup({ cycles: [{ ...NOVEMBER, startsOn: '2026-11-04' }, DECEMBER] });
    const data = await screen.findByRole('region', { name: 'Datos' });
    expect(within(data).getByRole('term')).toHaveTextContent('Inicio del curso');
    expect(within(data).getByRole('definition')).toHaveTextContent('4 de noviembre de 2026');
    expect(within(data).getByText('Lo fija el primer ciclo: para cambiarlo, edita ese ciclo.')).toBeInTheDocument();
    expect(within(data).queryByLabelText(/Inicio/)).not.toBeInTheDocument();
  });

  it('keeps the Editar and Eliminar of each cycle together in one group (S1)', async () => {
    setup({ cycles: [NOVEMBER, DECEMBER] });
    await screen.findByRole('button', { name: 'Editar ciclo del 2 de noviembre de 2026' });
    const groups = within(section('Ciclos')).getAllByRole('group');
    expect(groups.map((group) => within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label')))).toEqual([
      ['Editar ciclo del 2 de noviembre de 2026', 'Eliminar ciclo del 2 de noviembre de 2026'],
      ['Editar ciclo del 1 de diciembre de 2026', 'Eliminar ciclo del 1 de diciembre de 2026'],
    ]);
  });

  it('keeps the cycle panel actions in its sticky bar (S9)', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    const bar = within(screen.getByRole('form', { name: 'Ciclo' })).getByRole('button', { name: 'Guardar' }).parentElement;
    expect(bar).toHaveClass('slide-over__actions');
    expect(within(bar).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });
});

describe('AdminCourseDetail is academy only (S8)', () => {
  it('has no renter or rent field in the editor and no rented mark in the summary', async () => {
    setup({ courses: [{ ...COURSE, renterId: 'r-1' }] });
    await screen.findByLabelText('Género');
    expect(screen.queryByLabelText('Arrendatario')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Alquiler mensual/)).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Resumen' })).not.toHaveTextContent('Curso alquilado');
  });

  it('saves the course with its own fields only', async () => {
    const { user, coursesAdmin } = setup();
    await screen.findByLabelText('Género');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(coursesAdmin.updateCourse).toHaveBeenCalledWith('c-1', expect.objectContaining({
      genreId: 'salsa', coursePrice: 240,
    })));
    expect(coursesAdmin.updateCourse.mock.calls[0][1]).not.toHaveProperty('renterId');
  });
});

describe('AdminCourseDetail class dates (S7, A6)', () => {
  const CANCELLED = {
    id: 'x-1',
    courseId: 'c-1',
    date: '2026-12-02',
    startsAt: '19:00',
    reason: {
      id: null, party: null, label: null, detail: 'Teacher sick',
    },
  };
  const classes = () => section('Próximas clases');
  const rowOf = (name) => within(classes()).getByRole('row', { name });

  it('lists the next eight weeks of classes and marks the cancelled one with its reason', async () => {
    setup({
      cycles: [NOVEMBER, DECEMBER],
      admin: { listCancellations: vi.fn(async () => ok([CANCELLED])) },
    });
    const cancelled = await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    expect(cancelled).toHaveTextContent('19:00');
    expect(cancelled).toHaveTextContent('Anulada');
    expect(cancelled).toHaveTextContent('Anulada · Motivo: Teacher sick.');
    expect(rowOf(/30 de noviembre de 2026/)).not.toHaveTextContent('Anulada');
    expect(within(classes()).getAllByRole('row')).toHaveLength(1 + 1 + 13); // header, Mon 30 Nov, Dec
  });

  it('stops after eight weeks from today', async () => {
    setup({ cycles: [{ ...DECEMBER, endsOn: null }] });
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /22 de enero de 2027/ });
    expect(within(classes()).queryByText(/25 de enero de 2027/)).not.toBeInTheDocument();
  });

  const openCancel = async (user) => {
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Anular/ }));
    return screen.getByRole('form', { name: 'Anular clase' });
  };
  const send = (user, form) => user.click(within(form).getByRole('button', { name: 'Anular clase' }));

  it('cancels a class with its reason and detail, then reloads the page data', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER] });
    const form = await openCancel(user);
    await pickReason(user, form, 'Salud');
    await user.type(within(form).getByLabelText('Detalle (opcional)'), '  Teacher sick ');
    await send(user, form);
    await waitFor(() => expect(coursesAdmin.cancelClassDate).toHaveBeenCalledWith({
      courseId: 'c-1', date: '2026-12-02', startsAt: '19:00', reasonId: 'teacher-health', detail: 'Teacher sick',
    }));
    await waitFor(() => expect(coursesAdmin.listCourses).toHaveBeenCalledTimes(2));
  });

  it('groups the reasons by who is responsible and says who it is', async () => {
    const { user } = setup({ cycles: [DECEMBER] });
    const form = await openCancel(user);
    const select = within(form).getByLabelText('Motivo');
    await waitFor(() => expect(select).toBeEnabled());
    expect(within(select).getByRole('option', { name: 'Elige un motivo' })).toBeInTheDocument();
    expect(within(select).getAllByRole('group').map((g) => g.label))
      .toEqual(['Profesor', 'Academia', 'Externa', 'Otro']);
    expect(within(form).queryByText(/^Responsable:/)).not.toBeInTheDocument();
    expect(within(form).getByLabelText('Detalle (opcional)')).toHaveAccessibleDescription('Solo lo ve la administración.');
    await user.selectOptions(select, 'Mantenimiento del local');
    expect(select).toHaveAccessibleDescription('Responsable: la academia');
    await user.selectOptions(select, 'Paro');
    expect(select).toHaveAccessibleDescription('Responsable: una causa externa');
    await user.selectOptions(select, 'Personal');
    expect(select).toHaveAccessibleDescription('Responsable: el profesor');
    await user.selectOptions(select, 'Otro motivo');
    expect(within(form).queryByText(/^Responsable:/)).not.toBeInTheDocument();
    expect(within(form).getByLabelText('Detalle')).toBeInTheDocument();
  });

  it('sends nothing without a reason, without the detail of "Otro motivo" or with one too long', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER] });
    const form = await openCancel(user);
    await waitFor(() => expect(within(form).getByLabelText('Motivo')).toBeEnabled());
    await send(user, form);
    expect(within(form).getByLabelText('Motivo')).toHaveAccessibleDescription('Elige un motivo.');
    await pickReason(user, form, 'Otro motivo');
    await send(user, form);
    expect(within(form).getByLabelText('Detalle'))
      .toHaveAccessibleDescription('Solo lo ve la administración. Escribe el motivo en el detalle.');
    fireEvent.change(within(form).getByLabelText('Detalle'), { target: { value: 'x'.repeat(501) } });
    await send(user, form);
    expect(within(form).getByText('El detalle admite hasta 500 caracteres.')).toBeInTheDocument();
    expect(coursesAdmin.cancelClassDate).not.toHaveBeenCalled();
    await pickReason(user, form, 'Personal');
    fireEvent.change(within(form).getByLabelText('Detalle (opcional)'), { target: { value: '  ' } });
    await send(user, form);
    await waitFor(() => expect(coursesAdmin.cancelClassDate)
      .toHaveBeenCalledWith(expect.objectContaining({ reasonId: 'teacher-personal', detail: null })));
  });

  it('says it cannot load the reasons, sends nothing and tries again', async () => {
    const list = vi.fn(async () => fail('UNKNOWN'));
    const { user, coursesAdmin } = setup({
      cycles: [DECEMBER], admin: { listChangeReasons: list },
    });
    const form = await openCancel(user);
    expect(await within(form).findByRole('alert')).toHaveTextContent('No pudimos cargar los motivos.');
    expect(within(form).getByLabelText('Motivo')).toBeDisabled();
    expect(within(form).getByRole('button', { name: 'Anular clase' })).toBeDisabled();
    fireEvent.submit(form);
    expect(coursesAdmin.cancelClassDate).not.toHaveBeenCalled();
    list.mockResolvedValueOnce(ok(REASONS));
    await user.click(within(form).getByRole('button', { name: 'Reintentar' }));
    await pickReason(user, form);
    expect(within(form).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Anular clase' })).toBeEnabled();
  });

  it('shows the fixed message of a failed cancel, and just reloads on DUPLICATE', async () => {
    const cancel = vi.fn(async () => fail('INVALID'));
    const { user, coursesAdmin } = setup({
      cycles: [DECEMBER], admin: { cancelClassDate: cancel },
    });
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Anular/ }));
    await pickReason(user, screen.getByRole('form', { name: 'Anular clase' }));
    await user.click(within(screen.getByRole('form', { name: 'Anular clase' })).getByRole('button', { name: 'Anular clase' }));
    expect(await screen.findByText('Revisa los datos: alguno no es válido.')).toBeInTheDocument();
    cancel.mockResolvedValueOnce(fail('DUPLICATE'));
    await user.click(within(screen.getByRole('form', { name: 'Anular clase' })).getByRole('button', { name: 'Anular clase' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Anular clase' })).not.toBeInTheDocument());
    expect(coursesAdmin.listCourses).toHaveBeenCalledTimes(2);
  });

  it('restores a cancelled class, and says a rental holds the time on OVERLAP', async () => {
    const restore = vi.fn(async () => fail('OVERLAP'));
    const { user, coursesAdmin } = setup({
      cycles: [DECEMBER],
      admin: { listCancellations: vi.fn(async () => ok([CANCELLED])), restoreClassDate: restore },
    });
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Restaurar/ }));
    expect(await within(classes()).findByRole('alert')).toHaveTextContent('Un alquiler ocupa ese horario');
    expect(restore).toHaveBeenCalledWith('x-1');
    restore.mockResolvedValueOnce(ok());
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Restaurar/ }));
    await waitFor(() => expect(coursesAdmin.listCourses).toHaveBeenCalledTimes(3));
  });
});

describe('AdminCourseDetail teacher replacements (odd/tasks/teacher-replacements S3)', () => {
  const REPLACED = {
    id: 'r-1',
    courseId: 'c-1',
    date: '2026-12-02',
    startsAt: '19:00',
    teacherId: 't-2',
    reason: {
      id: null, party: null, label: null, detail: 'Congress',
    },
  };
  const classes = () => section('Próximas clases');
  const rowOf = (name) => within(classes()).getByRole('row', { name });
  const open = async (user, date) => {
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: date });
    await user.click(within(rowOf(date)).getByRole('button', { name: /^Reemplazo/ }));
    return screen.getByRole('form', { name: 'Reemplazo de profesor' });
  };

  it('marks a replaced class with who gives it', async () => {
    setup({ cycles: [DECEMBER], admin: { listReplacements: vi.fn(async () => ok([REPLACED])) } });
    const row = await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    await waitFor(() => expect(row).toHaveTextContent('Reemplazo'));
    expect(row).toHaveTextContent('La dicta Luis Soto');
    expect(rowOf(/\b4 de diciembre de 2026/)).not.toHaveTextContent('La dicta');
  });

  it('records another teacher than the titular, with its reason, then reloads the page data', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER] });
    const form = await open(user, /2 de diciembre de 2026/);
    expect(form).toHaveTextContent('Titular: Ana Pérez');
    const select = within(form).getByLabelText(/La dicta/);
    expect(within(select).queryByRole('option', { name: 'Ana Pérez' })).not.toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Guardar reemplazo' }));
    expect(within(form).getByText('Elige quién dicta la clase.')).toBeInTheDocument();
    expect(coursesAdmin.saveReplacement).not.toHaveBeenCalled();

    await user.selectOptions(select, 'Luis Soto');
    expect(form).toHaveTextContent('En el horario sigue Ana Pérez, con la nota «Esta clase la dicta Luis Soto en reemplazo.»');
    await pickReason(user, form);
    await user.type(within(form).getByLabelText('Detalle (opcional)'), '  Congress ');
    await user.click(within(form).getByRole('button', { name: 'Guardar reemplazo' }));
    await waitFor(() => expect(coursesAdmin.saveReplacement).toHaveBeenCalledWith({
      courseId: 'c-1', date: '2026-12-02', startsAt: '19:00', teacherId: 't-2', reasonId: 'teacher-personal', detail: 'Congress',
    }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Reemplazo de profesor' })).not.toBeInTheDocument());
    expect(coursesAdmin.listCourses).toHaveBeenCalledTimes(2);
    expect(coursesAdmin.listReplacements).toHaveBeenCalledTimes(2);
  });

  it('sends nothing without a reason, and keeps the panel open on a failure', async () => {
    const save = vi.fn(async () => fail('INVALID'));
    const { user } = setup({ cycles: [DECEMBER], admin: { saveReplacement: save } });
    const form = await open(user, /2 de diciembre de 2026/);
    await user.selectOptions(within(form).getByLabelText(/La dicta/), 'Luis Soto');
    await waitFor(() => expect(within(form).getByLabelText('Motivo')).toBeEnabled());
    await user.click(within(form).getByRole('button', { name: 'Guardar reemplazo' }));
    expect(within(form).getByText('Elige un motivo.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    await pickReason(user, form);
    await user.click(within(form).getByRole('button', { name: 'Guardar reemplazo' }));
    expect(await within(form).findByText('Revisa los datos: alguno no es válido.')).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ reasonId: 'teacher-personal', detail: null }));
  });

  it('starts from the stored reason of a replacement', async () => {
    const reason = {
      id: 'teacher-health', party: 'teacher', label: 'Salud', detail: 'Flu',
    };
    const { user } = setup({
      cycles: [DECEMBER],
      admin: { listReplacements: vi.fn(async () => ok([{ ...REPLACED, reason }])) },
    });
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    await waitFor(() => expect(rowOf(/2 de diciembre de 2026/)).toHaveTextContent('La dicta'));
    const form = await open(user, /2 de diciembre de 2026/);
    await waitFor(() => expect(within(form).getByLabelText('Motivo')).toHaveValue('teacher-health'));
    expect(within(form).getByLabelText('Detalle (opcional)')).toHaveValue('Flu');
  });

  it('opens a replaced class with its teacher and note, and removes the replacement', async () => {
    const { user, coursesAdmin } = setup({
      cycles: [DECEMBER], admin: { listReplacements: vi.fn(async () => ok([REPLACED])) },
    });
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    await waitFor(() => expect(rowOf(/2 de diciembre de 2026/)).toHaveTextContent('La dicta'));
    const form = await open(user, /2 de diciembre de 2026/);
    expect(within(form).getByLabelText(/La dicta/)).toHaveValue('t-2');
    expect(within(form).getByLabelText('Motivo')).toHaveValue('');
    expect(within(form).getByLabelText('Detalle (opcional)')).toHaveValue('Congress');
    await user.click(within(form).getByRole('button', { name: 'Quitar reemplazo' }));
    await waitFor(() => expect(coursesAdmin.removeReplacement).toHaveBeenCalledWith('r-1'));
    await waitFor(() => expect(coursesAdmin.listCourses).toHaveBeenCalledTimes(2));
  });

  it('says that cancelling a replaced class drops its replacement', async () => {
    const { user } = setup({
      cycles: [DECEMBER], admin: { listReplacements: vi.fn(async () => ok([REPLACED])) },
    });
    await within(await screen.findByRole('region', { name: 'Próximas clases' })).findByRole('row', { name: /2 de diciembre de 2026/ });
    await waitFor(() => expect(rowOf(/2 de diciembre de 2026/)).toHaveTextContent('La dicta'));
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Anular/ }));
    expect(screen.getByRole('form', { name: 'Anular clase' }))
      .toHaveTextContent('La dicta Luis Soto en reemplazo: al anularla se quita el reemplazo.');
  });

  it('offers no replacement on a cancelled class, nor a removal on a class without one', async () => {
    const { user } = setup({
      cycles: [DECEMBER],
      admin: {
        listCancellations: vi.fn(async () => ok([{
          id: 'x-1', courseId: 'c-1', date: '2026-12-04', startsAt: '19:00', reason: null,
        }])),
      },
    });
    const form = await open(user, /2 de diciembre de 2026/);
    expect(within(form).queryByRole('button', { name: 'Quitar reemplazo' })).not.toBeInTheDocument();
    expect(within(rowOf(/\b4 de diciembre de 2026/)).queryByRole('button', { name: /^Reemplazo/ })).not.toBeInTheDocument();
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminCourseDetail on a phone', () => {
  it('puts the way back first in the top bar, not among the actions', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    setup({ bar });

    expect(await within(bar).findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(within(bar).getAllByRole('link', { name: 'Volver a cursos' })).toHaveLength(1);
    expect(within(bar).getByRole('link', { name: 'Volver a cursos' })).toHaveClass('admin-bar__back');
    expect(within(bar).getByRole('button', { name: 'Eliminar curso' })).toBeInTheDocument();
    bar.remove();
  });
});

describe('AdminCourseDetail cancellation agreements (odd/tasks/cancellation-agreements S5 S6)', () => {
  // December 2026, Mon, Wed and Fri at 19:00: 2, 4, 7, 9, 11, 14, 16, 18, 21, 23, 25, 28 and 30.
  const plan = (id, extra = {}) => ({
    id, courseId: 'c-1', cycleId: 'y-2', firstClass: null, classCount: null, ...extra,
  });
  const STUDENTS = [
    { id: 's-1', name: 'Luis Gómez Ríos', plans: [plan('p-1')] },
    { id: 's-2', name: 'Ana Pérez Salas', plans: [plan('p-2', { firstClass: '2026-12-02', classCount: 6 })] },
    { id: 's-3', name: 'Jorge Quispe Mamani', plans: [plan('p-3', { firstClass: '2026-12-02', classCount: 13 })] },
    {
      id: 's-4', name: 'Pending Person', status: 'pending', plans: [plan('p-4')],
    },
  ];
  const CANCELLED = {
    id: 'x-2',
    courseId: 'c-1',
    date: '2026-12-07',
    startsAt: '19:00',
    reason: {
      id: 'teacher-personal', party: 'teacher', label: 'Personal', detail: 'Viaje de la profesora',
    },
  };
  const REFUND = {
    id: 'g-1',
    cancellationId: 'x-2',
    planId: 'p-1',
    kind: 'refund',
    compensationId: null,
    amount: 20,
    method: 'transfer',
    refundedOn: '2026-12-15',
    discountUsedBy: null,
    note: 'Pidió el dinero',
  };
  const classes = () => section('Próximas clases');
  const rowOf = (name) => within(classes()).getByRole('row', { name });
  const ready = async () => within(await screen.findByRole('region', { name: 'Próximas clases' }))
    .findByRole('row', { name: /7 de diciembre de 2026/ });
  const withCancelled = (extra = {}) => setup({
    cycles: [DECEMBER],
    students: STUDENTS,
    admin: { listCancellations: vi.fn(async () => ok([CANCELLED])), ...extra },
  });
  const openList = async (user) => {
    await ready();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Acuerdos 7 de diciembre/ })).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /^Acuerdos 7 de diciembre/ }));
    return screen.getByRole('dialog', { name: 'Acuerdos' });
  };
  const openForm = async (user, name) => {
    const panel = await openList(user);
    await user.click(within(panel).getByRole('button', { name }));
    return screen.getByRole('form', { name: 'Registrar acuerdo' });
  };

  it('previews who shifts and who needs an agreement before the class is cancelled', async () => {
    const { user } = setup({ cycles: [DECEMBER], students: STUDENTS });
    await ready();
    await user.click(within(rowOf(/7 de diciembre de 2026/)).getByRole('button', { name: /^Anular/ }));
    const form = screen.getByRole('form', { name: 'Anular clase' });
    const affects = await within(form).findByRole('region', { name: 'A quiénes afecta' });
    expect(within(form).getByText('Lunes 7 de diciembre de 2026, 19:00')).toBeInTheDocument();
    const [shifted, pending] = within(affects).getAllByRole('list');
    expect(within(affects).getByText('Se les corre una clase, sin que hagas nada')).toBeInTheDocument();
    expect(shifted).toHaveTextContent('Ana Pérez Salas');
    expect(shifted).toHaveTextContent('Plan de 6 clases: ahora termina el 16 de diciembre.');
    expect(within(affects).getByText('Necesitan un acuerdo')).toBeInTheDocument();
    expect(pending).toHaveTextContent('Luis Gómez Ríos');
    expect(pending).toHaveTextContent('Mes completo.');
    expect(pending).toHaveTextContent('Jorge Quispe Mamani');
    expect(pending).toHaveTextContent('Plan de 13 clases: ya termina el 30 de diciembre, el último día del ciclo.');
    expect(affects).toHaveTextContent('Después de anularla, registra en «Acuerdos» lo que converses con cada uno.');
    expect(affects).not.toHaveTextContent('Pending Person');
  });

  it('says nothing about who is affected when nobody is, and cancels as before', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER], students: [] });
    await ready();
    await user.click(within(rowOf(/7 de diciembre de 2026/)).getByRole('button', { name: /^Anular/ }));
    const form = screen.getByRole('form', { name: 'Anular clase' });
    expect(within(form).queryByText('A quiénes afecta')).not.toBeInTheDocument();
    await pickReason(user, form);
    await user.click(within(form).getByRole('button', { name: 'Anular clase' }));
    await waitFor(() => expect(coursesAdmin.cancelClassDate).toHaveBeenCalledWith({
      courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', reasonId: 'teacher-personal', detail: null,
    }));
  });

  it('counts the agreements a cancelled class still needs and offers "Acuerdos"', async () => {
    withCancelled();
    const row = await ready();
    await waitFor(() => expect(row).toHaveTextContent('2 acuerdos por registrar'));
    expect(row).toHaveTextContent('Anulada');
    expect(within(row).getByRole('button', { name: 'Acuerdos 7 de diciembre de 2026, 19:00' })).toBeInTheDocument();
    expect(within(rowOf(/9 de diciembre de 2026/)).queryByRole('button', { name: /^Acuerdos/ })).not.toBeInTheDocument();
  });

  it('works as if there were no agreements when the service has no listAgreements', async () => {
    setup({
      cycles: [DECEMBER],
      students: STUDENTS,
      admin: { listCancellations: vi.fn(async () => ok([CANCELLED])), listAgreements: undefined },
    });
    const row = await ready();
    await waitFor(() => expect(row).toHaveTextContent('2 acuerdos por registrar'));
  });

  it('keeps "Acuerdos" but no count once every agreement is recorded', async () => {
    setup({
      cycles: [DECEMBER],
      students: STUDENTS,
      admin: {
        listCancellations: vi.fn(async () => ok([CANCELLED])),
        listAgreements: vi.fn(async () => ok([REFUND, { ...REFUND, id: 'g-3', planId: 'p-3' }])),
      },
    });
    const row = await ready();
    await waitFor(() => expect(within(row).getByRole('button', { name: /^Acuerdos/ })).toBeInTheDocument());
    expect(row).not.toHaveTextContent('por registrar');
    expect(screen.queryByRole('status', { name: '' })).toBeNull();
  });

  it('shows a banner while an agreement is missing, also for a past class, and opens its panel', async () => {
    const PAST = {
      id: 'x-1',
      courseId: 'c-1',
      date: '2026-11-16',
      startsAt: '19:00',
      reason: null,
    };
    const { user } = setup({
      cycles: [NOVEMBER, DECEMBER],
      students: [{ id: 's-9', name: 'Rosa Lima', plans: [plan('p-9', { cycleId: 'y-1' })] }],
      admin: { listCancellations: vi.fn(async () => ok([PAST])) },
    });
    const banner = await screen.findByText(
      'Falta registrar 1 acuerdo de la clase anulada del 16 de noviembre.',
    );
    expect(banner.closest('[role="status"]')).toBeInTheDocument();
    await user.click(within(banner.closest('[role="status"]')).getByRole('button', { name: 'Ver acuerdos' }));
    const panel = screen.getByRole('dialog', { name: 'Acuerdos' });
    expect(panel).toHaveTextContent('Rosa Lima');
    expect(panel).toHaveTextContent('Por registrar');
  });

  it('keeps a past cancelled class in the list while it has agreements to record', async () => {
    const past = (id, date) => ({
      id, courseId: 'c-1', date, startsAt: '19:00', reason: null,
    });
    setup({
      cycles: [NOVEMBER, DECEMBER],
      students: [{ id: 's-9', name: 'Rosa Lima', plans: [plan('p-9', { cycleId: 'y-1' })] }],
      admin: {
        listCancellations: vi.fn(async () => ok([past('x-1', '2026-11-16'), past('x-3', '2026-11-18')])),
        listAgreements: vi.fn(async () => ok([{ ...REFUND, planId: 'p-9', cancellationId: 'x-3' }])),
      },
    });
    const row = await within(await screen.findByRole('region', { name: 'Próximas clases' }))
      .findByRole('row', { name: /16 de noviembre de 2026/ });
    expect(row).toHaveTextContent('1 acuerdo por registrar');
    expect(within(row).getByRole('button', { name: /^Acuerdos/ })).toBeInTheDocument();
    // The 18th has its agreement: it is history.
    expect(within(classes()).queryByRole('row', { name: /18 de noviembre de 2026/ })).not.toBeInTheDocument();
  });

  it('opens a cancelled class from ?acuerdos=<date>T<start>', async () => {
    setup({
      cycles: [DECEMBER],
      students: STUDENTS,
      path: '/admin/courses/c-1?acuerdos=2026-12-07T19:00',
      admin: { listCancellations: vi.fn(async () => ok([CANCELLED])) },
    });
    const panel = await screen.findByRole('dialog', { name: 'Acuerdos' });
    await waitFor(() => expect(panel).toHaveTextContent('Luis Gómez Ríos'));
    expect(panel).toHaveTextContent('Lunes 7 de diciembre de 2026, 19:00');
  });

  describe('of a replaced class (odd/tasks/single-class-rental-changes S5)', () => {
    const REPLACEMENT = {
      id: 'r-1',
      courseId: 'c-1',
      date: '2026-12-02',
      startsAt: '19:00',
      teacherId: 't-2',
      reason: {
        id: 'teacher-personal', party: 'teacher', label: 'Personal', detail: 'Viaja a un congreso',
      },
    };
    const MAKEUP = {
      id: 'g-5', cancellationId: null, replacementId: 'r-1', planId: 'p-1', kind: 'makeup', compensationId: 's-7', amount: null, method: null, refundedOn: null, discountUsedBy: null, note: null,
    };
    const IN_USE_REPLACED = 'El reemplazo de esta clase tiene acuerdos registrados: quítalos antes de anularla o de quitar el reemplazo.';
    const replaced = (agreements = [], admin = {}, options = {}) => setup({
      cycles: [DECEMBER],
      students: [
        ...STUDENTS,
        // Luis's make-up: a compensation of one class.
        ...(agreements.length ? [{ id: 's-7', name: 'Luis Gómez Ríos', plans: [plan('p-7', { firstClass: '2026-12-11', classCount: 1 })] }] : []),
      ],
      admin: {
        listReplacements: vi.fn(async () => ok([REPLACEMENT])),
        listAgreements: vi.fn(async () => ok(agreements)),
        ...admin,
      },
      ...options,
    });
    const openReplaced = async (user) => {
      await user.click(await screen.findByRole('button', { name: 'Acuerdos 2 de diciembre de 2026, 19:00' }));
      return screen.getByRole('dialog', { name: 'Acuerdos' });
    };

    it('lists everyone enrolled, nobody pending', async () => {
      const { user } = replaced([MAKEUP]);
      const panel = await openReplaced(user);
      await waitFor(() => expect(panel).toHaveTextContent('3 inscritos. 1 acuerdo registrado.'));
      expect(panel).toHaveTextContent('Miércoles 2 de diciembre de 2026, 19:00 · La dicta Luis Soto · Motivo del profesor: personal. Viaja a un congreso.');
      const [first, second] = within(panel).getAllByRole('listitem');
      expect(first).toHaveTextContent('Luis Gómez Ríos');
      expect(first).toHaveTextContent('Acordado');
      expect(first).toHaveTextContent('Recupera el viernes 11 de diciembre, 19:00, en Salsa · Básico.');
      expect(second).toHaveTextContent('Ana Pérez Salas');
      expect(second).toHaveTextContent('Plan de 6 clases');
      expect(second).not.toHaveTextContent('Por registrar');
      expect(within(second).getByRole('button', { name: 'Registrar acuerdo con Ana Pérez Salas' })).toBeInTheDocument();
      expect(panel).toHaveTextContent('Nadie queda pendiente: registra solo a quien no esté de acuerdo con el reemplazo. El acuerdo no cambia su asistencia.');
      expect(rowOf(/\b2 de diciembre de 2026/)).not.toHaveTextContent('por registrar');
    });

    it('records the agreement for the replacement and reads the page again', async () => {
      const { user, coursesAdmin } = replaced();
      const panel = await openReplaced(user);
      await user.click(await within(panel).findByRole('button', { name: 'Registrar acuerdo con Ana Pérez Salas' }));
      expect(screen.getByText('Por la clase del miércoles 2 de diciembre de 2026, 19:00, que dicta Luis Soto en reemplazo.')).toBeInTheDocument();
      const form = screen.getByRole('form', { name: 'Registrar acuerdo' });
      await user.click(within(form).getByRole('button', { name: /^Descuento/ }));
      await user.type(within(form).getByLabelText('Monto del descuento'), '20');
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordReplacementAgreement).toHaveBeenCalledWith({
        replacementId: 'r-1', planId: 'p-2', kind: 'discount', note: null, amount: 20,
      }));
      await waitFor(() => expect(coursesAdmin.listAgreements.mock.calls.length).toBeGreaterThan(1));
    });

    it('opens from ?acuerdos=<date>T<start>, also once the class is past', async () => {
      vi.setSystemTime(new Date('2026-12-05T15:00:00Z'));
      replaced([], {}, { path: '/admin/courses/c-1?acuerdos=2026-12-02T19:00' });
      const panel = await screen.findByRole('dialog', { name: 'Acuerdos' });
      expect(panel).toHaveTextContent('La dicta Luis Soto');
    });

    it('says why the class cannot be cancelled nor the replacement removed', async () => {
      const inUse = vi.fn(async () => ({ ok: false, code: 'IN_USE' }));
      const { user } = replaced([MAKEUP], { cancelClassDate: inUse, removeReplacement: inUse });
      await screen.findByRole('button', { name: 'Acuerdos 2 de diciembre de 2026, 19:00' });
      const row = rowOf(/\b2 de diciembre de 2026/);
      await user.click(within(row).getByRole('button', { name: /^Anular/ }));
      const form = screen.getByRole('form', { name: 'Anular clase' });
      await pickReason(user, form);
      await user.click(within(form).getByRole('button', { name: 'Anular clase' }));
      expect(await within(form).findByRole('alert')).toHaveTextContent(IN_USE_REPLACED);
      await user.click(within(form).getByRole('button', { name: 'Cancelar' }));
      await user.click(within(row).getByRole('button', { name: /^Reemplazo/ }));
      const replacing = screen.getByRole('form', { name: 'Reemplazo de profesor' });
      await user.click(within(replacing).getByRole('button', { name: 'Quitar reemplazo' }));
      expect(await within(replacing).findByRole('alert')).toHaveTextContent(IN_USE_REPLACED);
    });
  });

  it('shows no banner when nothing is owed', async () => {
    setup({ cycles: [DECEMBER], students: STUDENTS });
    await ready();
    expect(screen.queryByRole('button', { name: 'Ver acuerdos' })).not.toBeInTheDocument();
  });

  it('lists the affected students with where each stands and what was agreed', async () => {
    const { user } = setup({
      cycles: [DECEMBER],
      students: STUDENTS,
      admin: {
        listCancellations: vi.fn(async () => ok([CANCELLED])),
        listAgreements: vi.fn(async () => ok([REFUND])),
      },
    });
    const panel = await openList(user);
    const rows = within(panel).getAllByRole('listitem');
    expect(panel).toHaveTextContent('Lunes 7 de diciembre de 2026, 19:00 · Motivo del profesor: personal. Viaje de la profesora.');
    expect(panel).toHaveTextContent('A 1 se les corrió una clase. 1 acuerdo registrado y 1 por registrar.');
    expect(rows).toHaveLength(3); // pending, agreed, shifted
    expect(rows[0]).toHaveTextContent('Jorge Quispe Mamani');
    expect(rows[0]).toHaveTextContent('Por registrar');
    expect(within(rows[0]).getByRole('button', { name: 'Registrar acuerdo con Jorge Quispe Mamani' })).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('Luis Gómez Ríos');
    expect(rows[1]).toHaveTextContent('Acordado');
    expect(rows[1]).toHaveTextContent('Devolución de S/ 20.00 por transferencia, el 15 de diciembre.');
    expect(within(rows[1]).getByRole('button', { name: 'Cambiar el acuerdo con Luis Gómez Ríos' })).toBeInTheDocument();
    expect(rows[2]).toHaveTextContent('Ana Pérez Salas');
    expect(rows[2]).toHaveTextContent('Se corrió');
    expect(rows[2]).toHaveTextContent('Ahora termina el 16 de diciembre.');
    expect(within(rows[2]).getByRole('button', { name: 'Ana Pérez Salas recupera en otro horario' })).toBeInTheDocument();
  });

  describe('"Registrar acuerdo"', () => {
    const kind = (form, name) => within(form).getByRole('button', { name: new RegExp(`^${name}`) });

    it('has the four kinds as pressed buttons, the make-up first', async () => {
      const { user } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      expect(kind(form, 'Recupera en otro horario')).toHaveAttribute('aria-pressed', 'true');
      await user.click(kind(form, 'Devolución'));
      expect(kind(form, 'Devolución')).toHaveAttribute('aria-pressed', 'true');
      expect(kind(form, 'Recupera en otro horario')).toHaveAttribute('aria-pressed', 'false');
      expect(kind(form, 'Clases sin costo')).toBeInTheDocument();
      expect(kind(form, 'Descuento en el próximo pago')).toBeInTheDocument();
    });

    it('records a make-up in a class of this course', async () => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      const choose = within(form).getByLabelText('Clase');
      expect(within(choose).queryByRole('option', { name: /7 de diciembre/ })).not.toBeInTheDocument(); // cancelled
      await user.selectOptions(choose, 'Salsa · Básico — miércoles 9 de diciembre, 19:00');
      await user.type(within(form).getByLabelText('Nota interna (opcional)'), '  Prefiere bachata ');
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordAgreement).toHaveBeenCalledWith({
        cancellationId: 'x-2',
        planId: 'p-1',
        kind: 'makeup',
        compensation: { cycleId: 'y-2', firstClass: '2026-12-09', classCount: 1 },
        note: 'Prefiere bachata',
      }));
      await waitFor(() => expect(screen.queryByRole('form', { name: 'Registrar acuerdo' })).not.toBeInTheDocument());
      expect(coursesAdmin.listAgreements.mock.calls.length).toBeGreaterThan(1);
    });

    it('asks for the class before sending a make-up', async () => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      expect(within(form).getByText('Elige una clase.')).toBeInTheDocument();
      expect(coursesAdmin.recordAgreement).not.toHaveBeenCalled();
    });

    it('records free classes: a number of classes from a date, or the whole cycle', async () => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(kind(form, 'Clases sin costo'));
      await user.selectOptions(within(form).getByLabelText('Clases'), '2 clases');
      await user.selectOptions(within(form).getByLabelText('Desde'), 'viernes 4 de diciembre');
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordAgreement).toHaveBeenCalledWith({
        cancellationId: 'x-2',
        planId: 'p-1',
        kind: 'compensation',
        compensation: { cycleId: 'y-2', firstClass: '2026-12-04', classCount: 2 },
        note: null,
      }));
      await waitFor(() => expect(screen.queryByRole('form', { name: 'Registrar acuerdo' })).not.toBeInTheDocument());
      const again = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(kind(again, 'Clases sin costo'));
      await user.selectOptions(within(again).getByLabelText('Clases'), 'Todo el ciclo');
      expect(within(again).queryByLabelText('Desde')).not.toBeInTheDocument();
      await user.click(within(again).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordAgreement).toHaveBeenLastCalledWith(
        expect.objectContaining({
          kind: 'compensation', compensation: { cycleId: 'y-2', firstClass: null, classCount: null },
        }),
      ));
    });

    it('records a discount', async () => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(kind(form, 'Descuento en el próximo pago'));
      await user.type(within(form).getByLabelText('Monto del descuento'), '20.5');
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordAgreement).toHaveBeenCalledWith({
        cancellationId: 'x-2', planId: 'p-1', kind: 'discount', amount: 20.5, note: null,
      }));
    });

    it('records a refund with its method and date', async () => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(kind(form, 'Devolución'));
      await user.type(within(form).getByLabelText('Monto devuelto'), '20');
      await user.selectOptions(within(form).getByLabelText('Medio'), 'Transferencia');
      fireEvent.change(within(form).getByLabelText('Fecha'), { target: { value: '2026-12-15' } });
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordAgreement).toHaveBeenCalledWith({
        cancellationId: 'x-2',
        planId: 'p-1',
        kind: 'refund',
        amount: 20,
        method: 'transfer',
        refundedOn: '2026-12-15',
        note: null,
      }));
    });

    it.each(['0', '-5', 'abc', '10.123', ''])('refuses the amount "%s" without calling the adapter', async (amount) => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(kind(form, 'Devolución'));
      if (amount) await user.type(within(form).getByLabelText('Monto devuelto'), amount);
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      expect(within(form).getByText('Indica un monto mayor que cero, con hasta 2 decimales.')).toBeInTheDocument();
      expect(coursesAdmin.recordAgreement).not.toHaveBeenCalled();
    });

    it('refuses a note over 500 characters', async () => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(kind(form, 'Descuento en el próximo pago'));
      await user.type(within(form).getByLabelText('Monto del descuento'), '10');
      fireEvent.change(within(form).getByLabelText('Nota interna (opcional)'), { target: { value: 'x'.repeat(501) } });
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      expect(within(form).getByText('La nota puede tener hasta 500 caracteres.')).toBeInTheDocument();
      expect(coursesAdmin.recordAgreement).not.toHaveBeenCalled();
    });

    it('shows the fixed message of a refused agreement and keeps the form', async () => {
      const { user } = withCancelled({ recordAgreement: vi.fn(async () => fail('INVALID')) });
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(kind(form, 'Descuento en el próximo pago'));
      await user.type(within(form).getByLabelText('Monto del descuento'), '10');
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      expect(await within(form).findByText('Revisa los datos: alguno no es válido.')).toBeInTheDocument();
    });

    it('turns a shifted plan into a make-up', async () => {
      const { user, coursesAdmin } = withCancelled();
      const form = await openForm(user, 'Ana Pérez Salas recupera en otro horario');
      expect(kind(form, 'Recupera en otro horario')).toHaveAttribute('aria-pressed', 'true');
      await user.selectOptions(
        within(form).getByLabelText('Clase'),
        'Salsa · Básico — viernes 11 de diciembre, 19:00',
      );
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordAgreement).toHaveBeenCalledWith(
        expect.objectContaining({
          planId: 'p-2', kind: 'makeup', compensation: { cycleId: 'y-2', firstClass: '2026-12-11', classCount: 1 },
        }),
      ));
    });

    it('comes back to the list on "Cancelar"', async () => {
      const { user } = withCancelled();
      const form = await openForm(user, 'Registrar acuerdo con Luis Gómez Ríos');
      await user.click(within(form).getByRole('button', { name: 'Cancelar' }));
      expect(screen.getByRole('dialog', { name: 'Acuerdos' })).toBeInTheDocument();
    });
  });

  describe('changing and removing an agreement', () => {
    const agreed = (extra = {}) => withCancelled({
      listAgreements: vi.fn(async () => ok([REFUND])),
      ...extra,
    });

    it('opens the form filled with what was agreed and records the change', async () => {
      const { user, coursesAdmin } = agreed();
      const form = await openForm(user, 'Cambiar el acuerdo con Luis Gómez Ríos');
      expect(within(form).getByRole('button', { name: /^Devolución/ })).toHaveAttribute('aria-pressed', 'true');
      expect(within(form).getByLabelText('Monto devuelto')).toHaveValue('20.00');
      expect(within(form).getByLabelText('Medio')).toHaveValue('transfer');
      expect(within(form).getByLabelText('Fecha')).toHaveValue('2026-12-15');
      expect(within(form).getByLabelText('Nota interna (opcional)')).toHaveValue('Pidió el dinero');
      fireEvent.change(within(form).getByLabelText('Monto devuelto'), { target: { value: '25' } });
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordAgreement).toHaveBeenCalledWith(
        expect.objectContaining({
          planId: 'p-1', kind: 'refund', amount: 25, method: 'transfer', refundedOn: '2026-12-15', note: 'Pidió el dinero',
        }),
      ));
    });

    it('asks before removing, and removes after the confirmation', async () => {
      const { user, coursesAdmin } = agreed();
      const panel = await openList(user);
      await user.click(within(panel).getByRole('button', { name: 'Quitar el acuerdo con Luis Gómez Ríos' }));
      expect(coursesAdmin.removeAgreement).not.toHaveBeenCalled();
      const confirm = within(panel).getByRole('group', { name: 'Confirmar acuerdo' });
      expect(confirm).toHaveTextContent('¿Quitar el acuerdo con Luis Gómez Ríos?');
      await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
      expect(coursesAdmin.removeAgreement).not.toHaveBeenCalled();
      await user.click(within(panel).getByRole('button', { name: 'Quitar el acuerdo con Luis Gómez Ríos' }));
      await user.click(within(panel).getByRole('button', { name: 'Quitar' }));
      await waitFor(() => expect(coursesAdmin.removeAgreement).toHaveBeenCalledWith('g-1'));
      await waitFor(() => expect(coursesAdmin.listAgreements.mock.calls.length).toBeGreaterThan(1));
    });

    it('shows the fixed message when the removal fails', async () => {
      const { user } = agreed({ removeAgreement: vi.fn(async () => fail('NETWORK')) });
      const panel = await openList(user);
      await user.click(within(panel).getByRole('button', { name: 'Quitar el acuerdo con Luis Gómez Ríos' }));
      await user.click(within(panel).getByRole('button', { name: 'Quitar' }));
      expect(await within(panel).findByText('No hay conexión. Revisa tu internet e inténtalo de nuevo.')).toBeInTheDocument();
    });

    const IN_USE_TEXT = 'Esta compensación ya tiene faltas, recuperaciones o acuerdos registrados: quítalos antes de cambiar o quitar este acuerdo.';

    it('explains a removal refused because the compensation has history, and keeps the row', async () => {
      const { user } = agreed({ removeAgreement: vi.fn(async () => fail('IN_USE')) });
      const panel = await openList(user);
      await user.click(within(panel).getByRole('button', { name: 'Quitar el acuerdo con Luis Gómez Ríos' }));
      await user.click(within(panel).getByRole('button', { name: 'Quitar' }));
      expect(await within(panel).findByText(IN_USE_TEXT)).toBeInTheDocument();
      expect(within(panel).getByRole('button', { name: 'Cambiar el acuerdo con Luis Gómez Ríos' })).toBeInTheDocument();
    });

    it('explains a change refused because the compensation has history, and keeps the form open', async () => {
      const { user } = agreed({ recordAgreement: vi.fn(async () => fail('IN_USE')) });
      const form = await openForm(user, 'Cambiar el acuerdo con Luis Gómez Ríos');
      fireEvent.change(within(form).getByLabelText('Monto devuelto'), { target: { value: '25' } });
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      expect(await within(form).findByText(IN_USE_TEXT)).toBeInTheDocument();
      expect(screen.getByRole('form', { name: 'Registrar acuerdo' })).toBeInTheDocument();
    });
  });

  it('says a class with agreements must have them removed before it is restored', async () => {
    const { user } = withCancelled({ restoreClassDate: vi.fn(async () => fail('IN_USE')) });
    await ready();
    await user.click(within(rowOf(/7 de diciembre de 2026/)).getByRole('button', { name: /^Restaurar/ }));
    expect(await within(classes()).findByRole('alert'))
      .toHaveTextContent('Esta clase tiene acuerdos registrados: quítalos antes de restaurarla.');
  });
});

describe('AdminCourseDetail postponed classes (odd/tasks/class-postponements T3)', () => {
  // December 2026, Mon, Wed and Fri at 19:00 to 20:30.
  const plan = (id, extra = {}) => ({
    id, courseId: 'c-1', cycleId: 'y-2', firstClass: null, classCount: null, ...extra,
  });
  const STUDENTS = [
    { id: 's-1', name: 'Luis Gómez Ríos', plans: [plan('p-1')] },
    { id: 's-2', name: 'Ana Pérez Salas', plans: [plan('p-2', { firstClass: '2026-12-02', classCount: 6 })] },
    { id: 's-3', name: 'Jorge Quispe Mamani', plans: [plan('p-3')] },
  ];
  const MOVE = {
    id: 'm-1',
    courseId: 'c-1',
    date: '2026-12-16',
    startsAt: '19:00',
    newDate: '2026-12-19',
    newStartsAt: '13:00',
    newEndsAt: '14:30',
    reason: {
      id: null, party: null, label: null, detail: 'Ensayo de la compañía',
    },

  };
  const classes = () => section('Próximas clases');
  const rowOf = (name) => within(classes()).getByRole('row', { name });
  const ready = async (name = /2 de diciembre de 2026/) => within(
    await screen.findByRole('region', { name: 'Próximas clases' }),
  ).findByRole('row', { name });
  const withMove = (extra = {}, options = {}) => setup({
    cycles: [DECEMBER],
    students: STUDENTS,
    ...options,
    admin: { listPostponements: vi.fn(async () => ok([MOVE])), ...extra },
  });
  const postponeForm = () => screen.getByRole('form', { name: 'Postergar clase' });

  it('postpones a class with its reason, after asking the room what clashes', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER], students: STUDENTS });
    await ready();
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Postergar/ }));
    const form = postponeForm();
    expect(within(form).getByText('Miércoles 2 de diciembre de 2026, 19:00')).toBeInTheDocument();
    expect(within(form).getByLabelText('Desde')).toHaveValue('19:00');
    expect(within(form).getByLabelText('Hasta')).toHaveValue('20:30');
    const affects = within(form).getByRole('region', { name: 'A quiénes afecta' });
    expect(affects).toHaveTextContent('A los 3 inscritos. Para todos sigue siendo una clase de su plan: solo cambian el día y la hora.');
    fireEvent.change(within(form).getByLabelText('Nueva fecha'), { target: { value: '2026-12-05' } });
    expect(affects).toHaveTextContent('Si alguien no puede ir el sábado, no tiene falta: en la asistencia márcalo «Por la postergación»');
    fireEvent.change(within(form).getByLabelText('Desde'), { target: { value: '13:00' } });
    fireEvent.change(within(form).getByLabelText('Hasta'), { target: { value: '14:30' } });
    await pickReason(user, form, 'Otro motivo');
    await user.type(within(form).getByLabelText('Detalle'), ' Ensayo ');
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    await waitFor(() => expect(coursesAdmin.postponeClass).toHaveBeenCalledWith({
      courseId: 'c-1',
      date: '2026-12-02',
      startsAt: '19:00',
      newDate: '2026-12-05',
      newStartsAt: '13:00',
      newEndsAt: '14:30',
      reasonId: 'other',
      detail: 'Ensayo',
    }));
    expect(coursesAdmin.postponementClashes).toHaveBeenCalledWith({
      date: '2026-12-05', startsAt: '13:00', endsAt: '14:30', excludeId: undefined,
    });
    await waitFor(() => expect(coursesAdmin.listCourses).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('form', { name: 'Postergar clase' })).not.toBeInTheDocument();
  });

  it('asks for a date and a reason and refuses hours that end before they start', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER] });
    await ready();
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Postergar/ }));
    const form = postponeForm();
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    expect(within(form).getByText('Indica la nueva fecha.')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Nueva fecha'), { target: { value: '2026-12-05' } });
    fireEvent.change(within(form).getByLabelText('Hasta'), { target: { value: '18:00' } });
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    expect(within(form).getByText('La hora de fin va después de la de inicio.')).toBeInTheDocument();
    expect(coursesAdmin.postponeClass).not.toHaveBeenCalled();
    fireEvent.change(within(form).getByLabelText('Hasta'), { target: { value: '20:30' } });
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    expect(within(form).getByText('Elige un motivo.')).toBeInTheDocument();
    expect(coursesAdmin.postponementClashes).not.toHaveBeenCalled();
    await pickReason(user, form);
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    await waitFor(() => expect(coursesAdmin.postponeClass)
      .toHaveBeenCalledWith(expect.objectContaining({ reasonId: 'teacher-personal', detail: null })));
  });

  it('refuses a clash with the line the room gives, and ignores the class\'s own slot', async () => {
    const clashes = vi.fn(async () => ok([{
      kind: 'rental', label: 'Alquiler', startsAt: '16:00', endsAt: '19:00',
    }]));
    const { user, coursesAdmin } = setup({
      cycles: [DECEMBER], admin: { postponementClashes: clashes },
    });
    await ready();
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Postergar/ }));
    const form = postponeForm();
    await pickReason(user, form);
    fireEvent.change(within(form).getByLabelText('Nueva fecha'), { target: { value: '2026-12-05' } });
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    const alert = await within(form).findByRole('alert');
    expect(alert).toHaveTextContent('Choca con un alquiler, de 16:00 a 19:00.');
    expect(alert).toHaveTextContent('Hay un solo salón: la clase no puede coincidir con otra clase, un alquiler o una clase suelta. Cambia la fecha o la hora.');
    expect(coursesAdmin.postponeClass).not.toHaveBeenCalled();
    // The same day, a later hour: the slot it leaves is not a clash.
    clashes.mockResolvedValue(ok([{
      kind: 'course', label: 'Salsa · Básico', startsAt: '19:00', endsAt: '20:30',
    }]));
    fireEvent.change(within(form).getByLabelText('Nueva fecha'), { target: { value: '2026-12-02' } });
    fireEvent.change(within(form).getByLabelText('Desde'), { target: { value: '20:00' } });
    fireEvent.change(within(form).getByLabelText('Hasta'), { target: { value: '21:30' } });
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    await waitFor(() => expect(coursesAdmin.postponeClass).toHaveBeenCalledTimes(1));
  });

  it('says the room is taken when the database refuses, and that marks keep a class from moving', async () => {
    const post = vi.fn(async () => fail('OVERLAP'));
    const { user } = setup({ cycles: [DECEMBER], admin: { postponeClass: post } });
    await ready();
    await user.click(within(rowOf(/2 de diciembre de 2026/)).getByRole('button', { name: /^Postergar/ }));
    const form = postponeForm();
    await pickReason(user, form);
    fireEvent.change(within(form).getByLabelText('Nueva fecha'), { target: { value: '2026-12-05' } });
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('Ese día y hora chocan con otra clase');
    post.mockResolvedValueOnce(fail('IN_USE'));
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    await waitFor(() => expect(within(form).getByRole('alert')).toHaveTextContent('ya tiene marcas o acuerdos'));
  });

  it('lists the original row struck through and the moved class at its new date', async () => {
    withMove();
    const original = await ready(/16 de diciembre de 2026/);
    expect(original).toHaveTextContent('Postergada');
    expect(original).toHaveTextContent('Motivo: Ensayo de la compañía.');
    expect(original).toHaveTextContent('Pasa al sábado 19 de diciembre, 13:00–14:30');
    expect(within(original).getByText('19:00')).toHaveClass('course-classes__struck');
    expect(within(original).getAllByRole('button').map((b) => b.textContent)).toEqual(['Deshacer']);
    const moved = rowOf(/19 de diciembre de 2026/);
    expect(moved).toHaveTextContent('13:00');
    expect(moved).toHaveTextContent('Postergada');
    expect(moved).toHaveTextContent('del miércoles 16');
    expect(within(moved).getAllByRole('button').map((b) => b.textContent))
      .toEqual(['Reemplazo', 'Postergar', 'Anular']);
    const dates = within(classes()).getAllByRole('row').map((r) => r.textContent);
    const at = (text) => dates.findIndex((d) => d.startsWith(text));
    expect(at('16 de diciembre')).toBeLessThan(at('18 de diciembre'));
    expect(at('18 de diciembre')).toBeLessThan(at('19 de diciembre'));
    expect(at('19 de diciembre')).toBeLessThan(at('21 de diciembre'));
  });

  it('undoes a postponement, and explains a refusal', async () => {
    const undo = vi.fn(async () => fail('IN_USE'));
    const { user, coursesAdmin } = withMove({ undoPostponement: undo });
    await ready(/16 de diciembre de 2026/);
    await user.click(within(rowOf(/16 de diciembre de 2026/)).getByRole('button', { name: /^Deshacer/ }));
    expect(await within(classes()).findByRole('alert')).toHaveTextContent('ya tiene marcas o acuerdos');
    expect(undo).toHaveBeenCalledWith('m-1');
    undo.mockResolvedValueOnce(fail('OVERLAP'));
    await user.click(within(rowOf(/16 de diciembre de 2026/)).getByRole('button', { name: /^Deshacer/ }));
    await waitFor(() => expect(within(classes()).getByRole('alert')).toHaveTextContent('ocupa el horario original'));
    undo.mockResolvedValueOnce(ok());
    await user.click(within(rowOf(/16 de diciembre de 2026/)).getByRole('button', { name: /^Deshacer/ }));
    await waitFor(() => expect(within(classes()).queryByRole('alert')).not.toBeInTheDocument());
    expect(coursesAdmin.listCourses.mock.calls.length).toBeGreaterThan(2);
  });

  it('hides Deshacer once the moved class has happened', async () => {
    vi.setSystemTime(new Date('2026-12-03T15:00:00Z'));
    withMove({
      listPostponements: vi.fn(async () => ok([{
        ...MOVE, date: '2026-12-07', newDate: '2026-12-02', newStartsAt: '10:00', newEndsAt: '11:30',
      }])),
    });
    const original = await ready(/7 de diciembre de 2026/);
    expect(original).toHaveTextContent('Postergada');
    expect(within(original).queryByRole('button')).not.toBeInTheDocument();
  });

  it('postpones the moved class again directly, from its own row', async () => {
    const { user, coursesAdmin } = withMove();
    await ready(/19 de diciembre de 2026/);
    await user.click(within(rowOf(/19 de diciembre de 2026/)).getByRole('button', { name: /^Postergar/ }));
    const form = postponeForm();
    expect(within(form).getByLabelText('Nueva fecha')).toHaveValue('2026-12-19');
    expect(within(form).getByLabelText('Desde')).toHaveValue('13:00');
    expect(within(form).getByLabelText('Motivo')).toHaveValue('');
    expect(within(form).getByLabelText('Detalle (opcional)')).toHaveValue('Ensayo de la compañía');
    fireEvent.change(within(form).getByLabelText('Nueva fecha'), { target: { value: '2026-12-20' } });
    await pickReason(user, form);
    fireEvent.change(within(form).getByLabelText('Detalle (opcional)'), { target: { value: '' } });
    await user.click(within(form).getByRole('button', { name: 'Postergar clase' }));
    await waitFor(() => expect(coursesAdmin.repostponeClass).toHaveBeenCalledWith('m-1', {
      newDate: '2026-12-20', newStartsAt: '13:00', newEndsAt: '14:30', reasonId: 'teacher-personal', detail: null,
    }));
    expect(coursesAdmin.postponementClashes).toHaveBeenCalledWith(expect.objectContaining({ excludeId: 'm-1' }));
    expect(coursesAdmin.postponeClass).not.toHaveBeenCalled();
  });

  it('cancels and replaces a moved class under its original date and start', async () => {
    const { user, coursesAdmin } = withMove();
    await ready(/19 de diciembre de 2026/);
    await user.click(within(rowOf(/19 de diciembre de 2026/)).getByRole('button', { name: /^Anular/ }));
    await pickReason(user, screen.getByRole('form', { name: 'Anular clase' }));
    await user.click(within(screen.getByRole('form', { name: 'Anular clase' })).getByRole('button', { name: 'Anular clase' }));
    await waitFor(() => expect(coursesAdmin.cancelClassDate).toHaveBeenCalledWith({
      courseId: 'c-1', date: '2026-12-16', startsAt: '19:00', reasonId: 'teacher-personal', detail: null,
    }));
    await user.click(within(rowOf(/19 de diciembre de 2026/)).getByRole('button', { name: /^Reemplazo/ }));
    await user.selectOptions(screen.getByLabelText(/La dicta/), 'Luis Soto');
    await pickReason(user, screen.getByRole('form', { name: 'Reemplazo de profesor' }));
    await user.click(screen.getByRole('button', { name: 'Guardar reemplazo' }));
    await waitFor(() => expect(coursesAdmin.saveReplacement).toHaveBeenCalledWith(
      expect.objectContaining({ date: '2026-12-16', startsAt: '19:00', teacherId: 't-2' }),
    ));
  });

  describe('once the moved class happened and Luis was marked', () => {
    const marked = (extra = {}, options = {}) => withMove({
      listPostponementMisses: vi.fn(async () => ok(['p-1'])),
      ...extra,
    }, options);
    beforeEach(() => vi.setSystemTime(new Date('2026-12-20T15:00:00Z')));

    it('shows what is owed and only Acuerdos, and keeps the banner for cancellations', async () => {
      marked();
      const moved = await ready(/19 de diciembre de 2026/);
      expect(moved).toHaveTextContent('1 acuerdo por registrar');
      expect(within(moved).getAllByRole('button').map((b) => b.textContent)).toEqual(['Acuerdos']);
      expect(within(classes()).queryByRole('status')).not.toBeInTheDocument();
    });

    it('opens the agreements of the postponed class with who was marked', async () => {
      const { user } = marked();
      await ready(/19 de diciembre de 2026/);
      await user.click(screen.getByRole('button', { name: /^Acuerdos 19 de diciembre/ }));
      const panel = screen.getByRole('dialog', { name: 'Acuerdos' });
      expect(panel).toHaveTextContent('Sábado 19 de diciembre de 2026, 13:00 · Postergada del miércoles 16 · Motivo: Ensayo de la compañía.');
      expect(panel).toHaveTextContent('1 persona no vino por la postergación. 1 acuerdo por registrar.');
      expect(panel).toHaveTextContent('Luis Gómez Ríos');
      expect(panel).toHaveTextContent('Mes completo · No vino por la postergación');
      expect(panel).toHaveTextContent('Por registrar');
      expect(panel).not.toHaveTextContent('Ana Pérez Salas');
      expect(panel).toHaveTextContent('Aquí aparece quien marcaste «Por la postergación» en la asistencia de la clase postergada.');
    });

    it('records the agreement through the postponement and reads the page again', async () => {
      const { user, coursesAdmin } = marked();
      await ready(/19 de diciembre de 2026/);
      await user.click(screen.getByRole('button', { name: /^Acuerdos 19 de diciembre/ }));
      await user.click(screen.getByRole('button', { name: 'Registrar acuerdo con Luis Gómez Ríos' }));
      const form = screen.getByRole('form', { name: 'Registrar acuerdo' });
      expect(screen.getByText('Por la clase postergada del miércoles 16 al sábado 19 de diciembre de 2026, 13:00, a la que no vino.')).toBeInTheDocument();
      await user.click(within(form).getByRole('button', { name: /Descuento/ }));
      await user.type(within(form).getByLabelText('Monto del descuento'), '5');
      await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
      await waitFor(() => expect(coursesAdmin.recordPostponementAgreement).toHaveBeenCalledWith({
        postponementId: 'm-1', planId: 'p-1', kind: 'discount', note: null, amount: 5,
      }));
      expect(coursesAdmin.recordAgreement).not.toHaveBeenCalled();
      await waitFor(() => expect(coursesAdmin.listAgreements.mock.calls.length).toBeGreaterThan(1));
    });

    it('opens that panel from ?acuerdos=<original date>T<start>, even outside the list', async () => {
      marked({}, { path: '/admin/courses/c-1?acuerdos=2026-12-16T19:00' });
      const panel = await screen.findByRole('dialog', { name: 'Acuerdos' });
      expect(panel).toHaveTextContent('Postergada del miércoles 16');
      expect(within(classes()).queryByText(/16 de diciembre de 2026/)).not.toBeInTheDocument();
    });
  });
});
