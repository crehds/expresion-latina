import {
  act, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useParams,
} from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminCourses from './AdminCourses';

// The grid cannot be laid out in jsdom: the calendar is replaced by a stub that
// reports the week of 2026-11-02 and exposes its props, so a test can click on it.
const calendar = vi.hoisted(() => ({ props: null }));
vi.mock('../../components/WeekCalendar/WeekCalendar', async () => {
  const { useEffect } = await import('react');
  return {
    default: (props) => {
      calendar.props = props;
      const { onRangeChange } = props;
      // Once, like the library's datesSet on first render: the screen passes a new
      // callback on every render, and re-reporting the range would race the assertions.
      useEffect(() => {
        onRangeChange({ start: new Date(2026, 10, 2), end: new Date(2026, 10, 9) });
      }, []);
      return <div data-testid="week-calendar" />;
    },
  };
});

function DetailStub() {
  const { courseId } = useParams();
  return <p>{`Detalle de ${courseId}`}</p>;
}

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const slotRow = (id, cycleId, weekday, start = '19:00:00', end = '20:30:00') => ({
  id, cycle_id: cycleId, weekday, starts_at: start, ends_at: end,
});

const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  teachers: [{ id: 't-1', name: 'Ana Pérez' }],
  teacherGenres: [],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  holidays: [],
  courses: [],
  courseCycles: [],
  cycleSlots: [slotRow('s-1', 'y-1', 1), slotRow('s-2', 'y-1', 3)],
};
const COURSE = {
  id: 'c-1',
  genreId: 'salsa',
  teacherId: 't-1',
  roomId: 'sala-1',
  level: 'Básico',
  note: null,
  coursePrice: null,
  startsOn: '2026-11-02',
  endsOn: null,
};
const CYCLE = {
  id: 'y-1', courseId: 'c-1', startsOn: '2026-11-02', endsOn: null, monthlyPrice: 120,
};
function setup({
  catalog = CATALOG, courses = [COURSE], cycles = [CYCLE], admin = {},
} = {}) {
  const coursesAdmin = {
    listCourses: vi.fn(async () => ok(courses)),
    createCourse: vi.fn(async () => ok({ id: 'c-9' })),
    updateCourse: vi.fn(async () => ok()),
    removeCourse: vi.fn(async () => ok()),
    saveSlots: vi.fn(async () => ok()),
    listCycles: vi.fn(async () => ok(cycles)),
    createCycle: vi.fn(async () => ok()),
    updateCycle: vi.fn(async () => ok()),
    removeCycle: vi.fn(async () => ok()),
    ...admin,
  };
  const services = { catalog: { loadCatalog: vi.fn(async () => ok(catalog)) }, coursesAdmin };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={['/admin/courses']}>
        <Routes>
          <Route path="/admin/courses" element={<AdminCourses />} />
          <Route path="/admin/courses/:courseId" element={<DetailStub />} />
        </Routes>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return { coursesAdmin, user: userEvent.setup() };
}

const type = (label, value) => fireEvent.change(
  screen.getByLabelText(label),
  { target: { value } },
);

beforeEach(() => {
  // Only the clock (today is Sun 29 Nov in Lima): timers stay real for waitFor and userEvent.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-29T15:00:00Z') });
});
afterEach(() => vi.useRealTimers());

describe('AdminCourses list', () => {
  it('shows genre, teacher, slots, dates and price of each course in the table', async () => {
    setup();
    const row = (await screen.findByRole('row', { name: /Salsa · Básico/ }));
    expect(within(row).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(row).getByText('Lun y Mié 19:00-20:30')).toBeInTheDocument();
    expect(within(row).getByText(/Del 2 de noviembre de 2026/)).toBeInTheDocument();
    expect(within(row).getByText('S/ 120.00')).toBeInTheDocument();
  });

  it('summarises the cycle covering today, else the next to start, else the last (D3)', async () => {
    const cycle = (id, courseId, startsOn, endsOn, monthlyPrice) => ({
      id, courseId, startsOn, endsOn, monthlyPrice,
    });
    setup({
      catalog: {
        ...CATALOG,
        cycleSlots: [
          slotRow('s-0', 'y-0', 5, '18:00:00', '19:00:00'),
          ...CATALOG.cycleSlots,
          slotRow('s-3', 'y-2', 2, '20:00:00', '21:00:00'),
          slotRow('s-4', 'y-3', 6, '10:00:00', '11:00:00'),
          slotRow('s-5', 'y-4', 0, '10:00:00', '11:00:00'),
          slotRow('s-6', 'y-5', 4, '19:00:00', '20:00:00'),
          slotRow('s-7', 'y-6', 5, '19:00:00', '20:00:00'),
        ],
      },
      courses: [
        COURSE,
        {
          ...COURSE, id: 'c-2', genreId: 'bachata', level: null,
        },
        { ...COURSE, id: 'c-3', level: 'Avanzado' },
      ],
      cycles: [
        cycle('y-5', 'c-3', '2026-09-01', '2026-09-30', 80),
        cycle('y-0', 'c-1', '2026-10-01', '2026-10-31', 100),
        cycle('y-6', 'c-3', '2026-10-01', '2026-10-31', 85),
        CYCLE,
        cycle('y-3', 'c-2', '2026-12-01', '2026-12-31', 90),
        cycle('y-2', 'c-1', '2027-01-01', null, 150),
        cycle('y-4', 'c-2', '2027-01-01', null, 95),
      ],
    });
    const current = await screen.findByRole('row', { name: /Salsa · Básico/ });
    expect(within(current).getByText('Lun y Mié 19:00-20:30')).toBeInTheDocument();
    expect(within(current).getByText('S/ 120.00')).toBeInTheDocument();
    const next = screen.getByRole('row', { name: /Bachata/ });
    expect(within(next).getByText('Sáb 10:00-11:00')).toBeInTheDocument();
    expect(within(next).getByText('S/ 90.00')).toBeInTheDocument();
    const last = screen.getByRole('row', { name: /Salsa · Avanzado/ });
    expect(within(last).getByText('Vie 19:00-20:00')).toBeInTheDocument();
    expect(within(last).getByText('S/ 85.00')).toBeInTheDocument();
  });

  it('shows no schedule and no price for a course without cycles', async () => {
    setup({ cycles: [] });
    const row = await screen.findByRole('row', { name: /Salsa · Básico/ });
    expect(within(row).getByText('Sin precio')).toBeInTheDocument();
    expect(within(row).queryByText(/19:00/)).not.toBeInTheDocument();
  });

  it('says "Sin profesor" when the course has none', async () => {
    setup({ courses: [{ ...COURSE, teacherId: null }] });
    expect(await screen.findByText('Sin profesor')).toBeInTheDocument();
  });
});

describe('AdminCourses calendar', () => {
  const at = (day, hour, minute = 0) => new Date(2026, 10, day, hour, minute);

  it('shows the occurrences of the visible week and the holidays as background', async () => {
    setup({ catalog: { ...CATALOG, holidays: [{ day: '2026-11-04', name: 'Feriado' }] } });
    // Mon 2 and Wed 4 are the course's days; Wed 4 is a holiday.
    await waitFor(() => expect(calendar.props.events.map((e) => e.start.getDate())).toEqual([2]));
    expect(calendar.props.events[0]).toMatchObject({ title: 'Salsa · Básico' });
    expect(calendar.props.backgroundEvents).toEqual([expect.objectContaining({ title: 'Feriado' })]);
  });

  it('opens the quick create prefilled with the date, weekday and times of a slot', async () => {
    setup({ courses: [] });
    await screen.findByTestId('week-calendar');
    act(() => calendar.props.onSelectSlot({ start: at(4, 19), end: at(4, 20, 30) }));
    expect(await screen.findByRole('heading', { name: 'Nuevo curso' })).toBeInTheDocument();
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('2026-11-04');
    expect(screen.getByLabelText('Fin del ciclo (opcional)')).toHaveValue('2026-11-30');
    expect(screen.getByRole('checkbox', { name: 'Mié' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Lun' })).not.toBeChecked();
    expect(screen.getByLabelText('Desde')).toHaveValue('19:00');
    expect(screen.getByLabelText('Hasta')).toHaveValue('20:30');
  });

  it('goes to the detail page of a clicked course block', async () => {
    setup();
    await waitFor(() => expect(calendar.props.events.length).toBeGreaterThan(0));
    act(() => calendar.props.onSelectEvent(calendar.props.events[0].id));
    expect(await screen.findByText('Detalle de c-1')).toBeInTheDocument();
  });

  it('still opens an empty manual form from "Nuevo curso"', async () => {
    const { user } = setup({ courses: [] });
    await user.click(await screen.findByRole('button', { name: 'Nuevo curso' }));
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('');
    expect(screen.getByLabelText('Fin del ciclo (opcional)')).toHaveValue('');
    expect(screen.getByLabelText('Desde')).toHaveValue('');
  });

  it('goes to the detail page from "Editar" in the table', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Editar Salsa · Básico' }));
    expect(await screen.findByText('Detalle de c-1')).toBeInTheDocument();
  });
});

describe('AdminCourses quick create', () => {
  async function openNew({ courses = [], ...options } = {}) {
    const context = setup({ courses, ...options });
    await context.user.click(await screen.findByRole('button', { name: 'Nuevo curso' }));
    return context;
  }

  // Fills the identity and a Monday 19:00-20:00 first cycle starting on `startsOn`.
  async function fill(user, { startsOn = '2026-11-02', price = '120' } = {}) {
    await user.selectOptions(screen.getByRole('combobox', { name: 'Género' }), 'salsa');
    type('Inicio del ciclo', startsOn);
    type('Mensualidad en soles (opcional)', price);
    await user.click(screen.getByRole('checkbox', { name: 'Lun' }));
    type('Desde', '19:00');
    type('Hasta', '20:00');
  }

  const COURSE_PRICE = 'Precio del curso completo en soles (opcional)';
  const create = (user) => user.click(screen.getByRole('button', { name: 'Crear y abrir' }));

  it('asks for the identity and the first cycle', async () => {
    await openNew();
    [
      'Nivel (opcional)', 'Fin del curso (opcional)', 'Inicio del ciclo',
      'Fin del ciclo (opcional)', 'Mensualidad en soles (opcional)', 'Desde', 'Hasta',
    ].forEach((label) => {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    });
    // The list's grouping chips share these names, so the selects are found by role.
    ['Género', 'Profesor'].forEach((name) => {
      expect(screen.getByRole('combobox', { name })).toBeInTheDocument();
    });
    expect(screen.getByRole('group', { name: 'Días' })).toBeInTheDocument();
    ['Nota (opcional)', COURSE_PRICE].forEach((label) => {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    });
    expect(screen.queryByLabelText('Sala')).not.toBeInTheDocument(); // the only room is implied
  });

  it('asks for the room when the academy has several', async () => {
    await openNew({ catalog: { ...CATALOG, rooms: [...CATALOG.rooms, { id: 'sala-2', name: 'Sala 2' }] } });
    expect(screen.getByLabelText('Sala')).toHaveValue('');
  });

  it('proposes the end of the start month as the cycle end, and keeps a cleared end', async () => {
    await openNew();
    type('Inicio del ciclo', '2026-12-03');
    expect(screen.getByLabelText('Fin del ciclo (opcional)')).toHaveValue('2026-12-31');
    type('Fin del ciclo (opcional)', '');
    type('Inicio del ciclo', '2026-12-05');
    expect(screen.getByLabelText('Fin del ciclo (opcional)')).toHaveValue('');
  });

  it('asks for what is missing', async () => {
    const { user, coursesAdmin } = await openNew();
    await create(user);
    expect(screen.getByText('Elige un género.')).toBeInTheDocument();
    expect(screen.getByText('Indica una fecha de inicio válida.')).toBeInTheDocument();
    expect(screen.getByText('Elige al menos un día.')).toBeInTheDocument();
    expect(screen.getByText('La hora de fin va después de la de inicio.')).toBeInTheDocument();
    expect(coursesAdmin.createCourse).not.toHaveBeenCalled();
  });

  it('refuses a level longer than 60 characters and ends before the start', async () => {
    const { user, coursesAdmin } = await openNew();
    await fill(user);
    type('Nivel (opcional)', 'x'.repeat(61));
    type('Fin del curso (opcional)', '2026-11-01');
    type('Fin del ciclo (opcional)', '2026-11-01');
    await create(user);
    expect(screen.getByText('El nivel admite hasta 60 caracteres.')).toBeInTheDocument();
    expect(screen.getAllByText('El fin no puede ser antes del inicio.')).toHaveLength(2);
    expect(coursesAdmin.createCourse).not.toHaveBeenCalled();
  });

  it('creates the course with its first cycle and opens its detail page', async () => {
    const { user, coursesAdmin } = await openNew();
    await fill(user);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Profesor' }), 't-1');
    type('Nivel (opcional)', ' Básico ');
    await user.click(screen.getByRole('checkbox', { name: 'Mié' }));
    await create(user);
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith({
      genreId: 'salsa',
      teacherId: 't-1',
      roomId: 'sala-1',
      level: 'Básico',
      note: null,
      coursePrice: null,
      startsOn: '2026-11-02',
      endsOn: null,
    }, {
      startsOn: '2026-11-02',
      endsOn: '2026-11-30',
      monthlyPrice: 120,
      slots: [
        { weekday: 1, startsAt: '19:00', endsAt: '20:00' },
        { weekday: 3, startsAt: '19:00', endsAt: '20:00' },
      ],
    }));
    expect(await screen.findByText('Detalle de c-9')).toBeInTheDocument();
  });

  it('records the monthly price as the course price when the course ends and the cycle is one month', async () => {
    const { user, coursesAdmin } = await openNew();
    // Mon 30 Nov has fewer than 7 days in November, so it counts with December: one month.
    await fill(user, { startsOn: '2026-11-30' });
    type('Fin del ciclo (opcional)', '2026-12-31');
    type('Fin del curso (opcional)', '2026-12-31');
    expect(screen.queryByLabelText(COURSE_PRICE)).not.toBeInTheDocument();
    await create(user);
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith(
      expect.objectContaining({ coursePrice: 120, startsOn: '2026-11-30', endsOn: '2026-12-31' }),
      expect.objectContaining({ startsOn: '2026-11-30', endsOn: '2026-12-31', monthlyPrice: 120 }),
    ));
  });

  it('asks the full-course price when the course ends and its first cycle spans two months', async () => {
    const { user, coursesAdmin } = await openNew();
    await fill(user);
    type('Fin del ciclo (opcional)', '2026-12-31');
    expect(screen.queryByLabelText(COURSE_PRICE)).not.toBeInTheDocument();
    type('Fin del curso (opcional)', '2027-01-31');
    type(COURSE_PRICE, '220');
    await create(user);
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith(
      expect.objectContaining({ coursePrice: 220, endsOn: '2027-01-31' }),
      expect.objectContaining({ endsOn: '2026-12-31', monthlyPrice: 120 }),
    ));
  });

  it('asks only the monthly price for an open first cycle, and keeps it as the course price', async () => {
    const { user, coursesAdmin } = await openNew();
    await fill(user);
    type('Fin del ciclo (opcional)', '');
    type('Fin del curso (opcional)', '2027-01-31');
    expect(screen.queryByLabelText(COURSE_PRICE)).not.toBeInTheDocument();
    await create(user);
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith(
      expect.objectContaining({ coursePrice: 120, endsOn: '2027-01-31' }),
      expect.objectContaining({ endsOn: null, monthlyPrice: 120 }),
    ));
  });

  it('saves no course price for a course without an end', async () => {
    const { user, coursesAdmin } = await openNew();
    await fill(user);
    type('Fin del ciclo (opcional)', '2026-12-31');
    expect(screen.queryByLabelText(COURSE_PRICE)).not.toBeInTheDocument();
    await create(user);
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith(
      expect.objectContaining({ coursePrice: null, endsOn: null }),
      expect.objectContaining({ endsOn: '2026-12-31', monthlyPrice: 120 }),
    ));
  });

  it('stays in the panel and shows the message when the create fails', async () => {
    const { user } = await openNew({ admin: { createCourse: vi.fn(async () => fail('FORBIDDEN')) } });
    await fill(user);
    await create(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso');
    expect(screen.queryByText(/Detalle de/)).not.toBeInTheDocument();
  });
});

describe('AdminCourses without a backend', () => {
  it('renders only its heading', () => {
    render(
      <BackendContext.Provider value={{ enabled: false, services: null }}>
        <MemoryRouter>
          <AdminCourses />
        </MemoryRouter>
      </BackendContext.Provider>,
    );
    expect(screen.getByRole('heading', { name: 'Cursos' })).toBeInTheDocument();
  });
});

describe('AdminCourses layout (odd/tasks/admin-polish S1, S9)', () => {
  it('puts the row action in a group and the quick create actions in the panel sticky bar', async () => {
    const { user } = setup();
    const row = await screen.findByRole('row', { name: /Salsa · Básico/ });
    expect(within(within(row).getByRole('group')).getByRole('button', { name: 'Editar Salsa · Básico' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nuevo curso' }));
    const bar = screen.getByRole('button', { name: 'Crear y abrir' }).parentElement;
    expect(bar).toHaveClass('slide-over__actions');
    expect(within(bar).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });
});

describe('AdminCourses list grouping, filter and search (odd/tasks/admin-polish S10)', () => {
  const cycle = (id, courseId, startsOn, endsOn = null) => ({
    id, courseId, startsOn, endsOn, monthlyPrice: 100,
  });
  const base = { ...COURSE, level: null };
  // Today is Sun 2026-11-29. c-1 Salsa/Ana runs Mon+Wed; c-2 Bachata/Luis starts Dec 1 on Sat;
  // c-3 Salsa without teacher ended in October on Fri; c-4 Salsa has no cycles.
  const SCENARIO = {
    catalog: {
      ...CATALOG,
      teachers: [{ id: 't-1', name: 'Ana Pérez' }, { id: 't-2', name: 'Luis Gómez' }],
      cycleSlots: [
        slotRow('s-1', 'y-1', 1), slotRow('s-2', 'y-1', 3),
        slotRow('s-3', 'y-2', 6), slotRow('s-4', 'y-3', 5),
      ],
    },
    courses: [
      { ...base, id: 'c-1', level: 'Básico' },
      {
        ...base, id: 'c-2', genreId: 'bachata', teacherId: 't-2', note: 'Con sala grande',
      },
      {
        ...base, id: 'c-3', teacherId: null, level: 'Avanzado',
      },
      { ...base, id: 'c-4', level: 'Inicial' },
    ],
    cycles: [
      cycle('y-1', 'c-1', '2026-11-02'),
      cycle('y-2', 'c-2', '2026-12-01'),
      cycle('y-3', 'c-3', '2026-09-01', '2026-10-31'),
    ],
  };
  const names = () => screen.queryAllByRole('button', { name: /^Editar /, hidden: true }).map((b) => b.getAttribute('aria-label'));

  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('groups by genre by default, each group closed with a one-line summary', async () => {
    setup(SCENARIO);
    expect(await screen.findByText('Bachata · 1 curso · 0 vigentes')).toBeInTheDocument();
    expect(screen.getByText('Salsa · 3 cursos · 1 vigente')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Género' })).toBeChecked();
    expect(document.querySelectorAll('details[open]')).toHaveLength(0);
  });

  it('groups by teacher, with "Sin profesor" for a course without one', async () => {
    const { user } = setup(SCENARIO);
    await user.click(await screen.findByRole('radio', { name: 'Profesor' }));
    expect(screen.getByText('Ana Pérez · 2 cursos · 1 vigente')).toBeInTheDocument();
    expect(screen.getByText('Luis Gómez · 1 curso · 0 vigentes')).toBeInTheDocument();
    expect(screen.getByText('Sin profesor · 1 curso · 0 vigentes')).toBeInTheDocument();
  });

  it('groups by weekday of the summary cycle: a course with several days appears under each', async () => {
    const { user } = setup(SCENARIO);
    await user.click(await screen.findByRole('radio', { name: 'Día' }));
    expect(screen.getByText('Lunes · 1 curso · 1 vigente')).toBeInTheDocument();
    expect(screen.getByText('Miércoles · 1 curso · 1 vigente')).toBeInTheDocument();
    expect(screen.getByText('Viernes · 1 curso · 0 vigentes')).toBeInTheDocument();
    expect(screen.getByText('Sábado · 1 curso · 0 vigentes')).toBeInTheDocument();
    expect(screen.getByText('Sin horario · 1 curso · 0 vigentes')).toBeInTheDocument();
    expect(names().filter((n) => n === 'Editar Salsa · Básico')).toHaveLength(2);
  });

  it('filters by status; a course without cycles counts as próximo', async () => {
    const { user } = setup(SCENARIO);
    await screen.findByText('Bachata · 1 curso · 0 vigentes');
    await user.click(screen.getByRole('radio', { name: 'Vigentes' }));
    expect(names()).toEqual(['Editar Salsa · Básico']);
    await user.click(screen.getByRole('radio', { name: 'Próximos' }));
    expect(names().sort()).toEqual(['Editar Bachata', 'Editar Salsa · Inicial']);
    await user.click(screen.getByRole('radio', { name: 'Terminados' }));
    expect(names()).toEqual(['Editar Salsa · Avanzado']);
  });

  it('says so when the filter leaves nothing', async () => {
    const { user } = setup({ ...SCENARIO, cycles: [] });
    await screen.findByText('Salsa · 3 cursos · 0 vigentes');
    await user.click(screen.getByRole('radio', { name: 'Terminados' }));
    expect(screen.getByText('No hay cursos que coincidan.')).toBeInTheDocument();
  });

  it('searches genre, teacher, level and note across the groups', async () => {
    const { user } = setup(SCENARIO);
    const search = await screen.findByRole('searchbox', { name: 'Buscar cursos' });
    await user.type(search, 'luis');
    expect(names()).toEqual(['Editar Bachata']);
    expect(screen.queryByText(/^Salsa ·/)).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'AVANZADO');
    expect(names()).toEqual(['Editar Salsa · Avanzado']);
    await user.clear(search);
    await user.type(search, 'sala grande');
    expect(names()).toEqual(['Editar Bachata']);
    await user.clear(search);
    await user.type(search, 'zzz');
    expect(screen.getByText('No hay cursos que coincidan.')).toBeInTheDocument();
  });

  it('opens the groups that match while searching', async () => {
    const { user } = setup(SCENARIO);
    await user.type(await screen.findByRole('searchbox', { name: 'Buscar cursos' }), 'luis');
    expect(document.querySelectorAll('details[open]')).toHaveLength(1);
  });

  it('shows 20 courses of a group and 20 more on "Mostrar más"', async () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ ...base, id: `m-${i}`, level: `Nivel ${i}` }));
    const { user } = setup({ ...SCENARIO, courses: many, cycles: [] });
    await screen.findByText('Salsa · 25 cursos · 0 vigentes');
    expect(names()).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Mostrar más' }));
    expect(names()).toHaveLength(25);
    expect(screen.queryByRole('button', { name: 'Mostrar más' })).not.toBeInTheDocument();
  });

  it('remembers the grouping and the filter', async () => {
    const first = setup(SCENARIO);
    await first.user.click(await screen.findByRole('radio', { name: 'Profesor' }));
    await first.user.click(screen.getByRole('radio', { name: 'Vigentes' }));
    document.body.innerHTML = '';
    setup(SCENARIO);
    expect(await screen.findByRole('radio', { name: 'Profesor' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Vigentes' })).toBeChecked();
  });

  it('renders with the defaults when the storage throws', async () => {
    const boom = () => { throw new Error('blocked'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(boom);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(boom);
    const { user } = setup(SCENARIO);
    expect(await screen.findByRole('radio', { name: 'Género' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Profesor' }));
    expect(screen.getByRole('radio', { name: 'Profesor' })).toBeChecked();
  });

  it('ignores a stored value it does not know', async () => {
    window.localStorage.setItem('courses-admin:group', 'nonsense');
    setup(SCENARIO);
    expect(await screen.findByRole('radio', { name: 'Género' })).toBeChecked();
  });

  it('still creates from the panel and deletes nothing by itself', async () => {
    const { user, coursesAdmin } = setup(SCENARIO);
    await user.click(await screen.findByRole('button', { name: 'Nuevo curso' }));
    expect(screen.getByRole('button', { name: 'Crear y abrir' })).toBeInTheDocument();
    expect(coursesAdmin.removeCourse).not.toHaveBeenCalled();
  });
});
