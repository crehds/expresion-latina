import {
  act, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });

const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  teachers: [{ id: 't-1', name: 'Ana Pérez' }],
  teacherGenres: [],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  holidays: [],
  courses: [],
  courseSlots: [
    {
      id: 's-1', course_id: 'c-1', weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
    },
    {
      id: 's-2', course_id: 'c-1', weekday: 3, starts_at: '19:00:00', ends_at: '20:30:00',
    },
  ],
};
const COURSE = {
  id: 'c-1',
  genreId: 'salsa',
  teacherId: 't-1',
  roomId: 'sala-1',
  level: 'Básico',
  note: null,
  monthlyPrice: 120,
  startsOn: '2026-11-02',
  endsOn: null,
};
// Mon, Wed and Fri 19:00: December 2026 holds 13 of them, 12 without Friday the 25th.
const THREE_DAYS = [1, 3, 5].map((weekday, i) => ({
  id: `s-${i}`, course_id: 'c-1', weekday, starts_at: '19:00:00', ends_at: '20:00:00',
}));

function setup({
  catalog = CATALOG, courses = [COURSE], cycles = [], admin = {},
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
      <AdminCourses />
    </BackendContext.Provider>,
  );
  return { coursesAdmin, user: userEvent.setup() };
}

const type = (label, value) => fireEvent.change(
  screen.getByLabelText(label),
  { target: { value } },
);

describe('AdminCourses list', () => {
  it('shows genre, teacher, slots, dates and price of each course in the table', async () => {
    setup();
    const row = (await screen.findByRole('row', { name: /Salsa · Básico/ }));
    expect(within(row).getByText('Ana Pérez')).toBeInTheDocument();
    expect(within(row).getByText('Lun y Mié 19:00-20:30')).toBeInTheDocument();
    expect(within(row).getByText(/Del 2 de noviembre de 2026/)).toBeInTheDocument();
    expect(within(row).getByText('S/ 120.00')).toBeInTheDocument();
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

  it('opens a new course prefilled with the date, weekday and times of a slot', async () => {
    const { user, coursesAdmin } = setup({ courses: [] });
    await screen.findByTestId('week-calendar');
    act(() => calendar.props.onSelectSlot({ start: at(4, 19), end: at(4, 20, 30) }));
    expect(await screen.findByRole('heading', { name: 'Nuevo curso' })).toBeInTheDocument();
    expect(screen.getByLabelText('Inicio')).toHaveValue('2026-11-04');
    expect(screen.getByLabelText('Día')).toHaveValue('3');
    expect(screen.getByLabelText('Desde')).toHaveValue('19:00');
    expect(screen.getByLabelText('Hasta')).toHaveValue('20:30');
    await user.selectOptions(screen.getByLabelText('Género'), 'salsa');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith(
      expect.objectContaining({ genreId: 'salsa', startsOn: '2026-11-04' }),
      [{ weekday: 3, startsAt: '19:00', endsAt: '20:30' }],
    ));
  });

  it('opens the edit panel of a clicked course block, with its cycles and delete', async () => {
    setup();
    await waitFor(() => expect(calendar.props.events.length).toBeGreaterThan(0));
    act(() => calendar.props.onSelectEvent(calendar.props.events[0].id));
    expect(await screen.findByRole('heading', { name: 'Salsa · Básico' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nivel (opcional)')).toHaveValue('Básico');
    expect(await screen.findByRole('button', { name: 'Agregar ciclo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Eliminar curso' })).toBeInTheDocument();
  });

  it('still opens an empty manual form from "Nuevo curso"', async () => {
    const { user } = setup({ courses: [] });
    await user.click(await screen.findByRole('button', { name: 'Nuevo curso' }));
    expect(screen.getByLabelText('Inicio')).toHaveValue('');
    expect(screen.queryByLabelText('Desde')).not.toBeInTheDocument();
  });
});

describe('AdminCourses form', () => {
  async function openNew() {
    const context = setup({ courses: [] });
    await context.user.click(await screen.findByRole('button', { name: 'Nuevo curso' }));
    return context;
  }

  it('preselects the only room and asks for the rest', async () => {
    const { user } = await openNew();
    expect(screen.getByLabelText('Sala')).toHaveValue('sala-1');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('Elige un género.')).toBeInTheDocument();
    expect(screen.getByText('Indica una fecha de inicio válida.')).toBeInTheDocument();
    expect(screen.getByText('Agrega al menos un horario.')).toBeInTheDocument();
  });

  it('refuses a slot that ends before it starts', async () => {
    const { user, coursesAdmin } = await openNew();
    await user.selectOptions(screen.getByLabelText('Género'), 'salsa');
    type('Inicio', '2026-11-02');
    await user.click(screen.getByRole('button', { name: 'Agregar horario' }));
    type('Desde', '20:00');
    type('Hasta', '19:00');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('En cada horario, la hora de fin va después de la de inicio.')).toBeInTheDocument();
    expect(coursesAdmin.createCourse).not.toHaveBeenCalled();
  });

  it('refuses a repeated weekday and start', async () => {
    const { user, coursesAdmin } = await openNew();
    await user.selectOptions(screen.getByLabelText('Género'), 'salsa');
    type('Inicio', '2026-11-02');
    await user.click(screen.getByRole('button', { name: 'Agregar horario' }));
    await user.click(screen.getByRole('button', { name: 'Agregar horario' }));
    screen.getAllByLabelText('Desde').forEach((el) => fireEvent.change(el, { target: { value: '19:00' } }));
    screen.getAllByLabelText('Hasta').forEach((el) => fireEvent.change(el, { target: { value: '20:00' } }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('No repitas el mismo día y hora de inicio.')).toBeInTheDocument();
    expect(coursesAdmin.createCourse).not.toHaveBeenCalled();
  });

  it('refuses a negative price', async () => {
    const { user } = await openNew();
    type('Mensualidad en soles (opcional)', '-1');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('La mensualidad no puede ser negativa.')).toBeInTheDocument();
  });

  it('creates a course with its slots', async () => {
    const { user, coursesAdmin } = await openNew();
    await user.selectOptions(screen.getByLabelText('Género'), 'salsa');
    type('Mensualidad en soles (opcional)', '90');
    type('Inicio', '2026-11-02');
    await user.click(screen.getByRole('button', { name: 'Agregar horario' }));
    type('Desde', '19:00');
    type('Hasta', '20:00');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith({
      genreId: 'salsa',
      teacherId: null,
      roomId: 'sala-1',
      level: null,
      note: null,
      monthlyPrice: 90,
      startsOn: '2026-11-02',
      endsOn: null,
    }, [{ weekday: 1, startsAt: '19:00', endsAt: '20:00' }]));
  });

  it('warns about a clash in the same room without blocking the save', async () => {
    const { user, coursesAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Nuevo curso' }));
    await user.selectOptions(screen.getByLabelText('Género'), 'bachata');
    type('Inicio', '2026-11-09');
    await user.click(screen.getByRole('button', { name: 'Agregar horario' }));
    type('Desde', '20:00');
    type('Hasta', '21:00');
    expect(screen.getByRole('status')).toHaveTextContent('Se cruza con otro curso en la misma sala');
    expect(screen.getByRole('status')).toHaveTextContent('Salsa · Básico, Lunes 20:00-21:00');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalled());
  });

  it('edits a course and saves its slots', async () => {
    const { user, coursesAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Editar Salsa · Básico' }));
    await user.click(screen.getAllByRole('button', { name: 'Quitar horario' })[1]);
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.saveSlots).toHaveBeenCalledWith('c-1', [
      {
        id: 's-1', weekday: 1, startsAt: '19:00', endsAt: '20:30',
      },
    ]));
    expect(coursesAdmin.updateCourse).toHaveBeenCalledWith('c-1', expect.objectContaining({ monthlyPrice: 120 }));
  });

  it('shows the fixed message of a failed save', async () => {
    const { user } = setup({ admin: { updateCourse: vi.fn(async () => fail('FORBIDDEN')) } });
    await user.click(await screen.findByRole('button', { name: 'Editar Salsa · Básico' }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso');
  });
});

describe('AdminCourses level', () => {
  it('saves a course whose level is text without a validation error', async () => {
    const { user, coursesAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Editar Salsa · Básico' }));
    expect(screen.getByLabelText('Nivel (opcional)')).toHaveValue('Básico');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.updateCourse).toHaveBeenCalledWith(
      'c-1',
      expect.objectContaining({ level: 'Básico' }),
    ));
    expect(screen.queryByText(/El nivel/)).not.toBeInTheDocument();
  });

  it('refuses a level longer than 60 characters, and names a course without level by its genre', async () => {
    const { user } = setup({ courses: [{ ...COURSE, level: null }] });
    expect(await screen.findByRole('row', { name: /Salsa/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Editar Salsa' }));
    type('Nivel (opcional)', 'x'.repeat(61));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByText('El nivel admite hasta 60 caracteres.')).toBeInTheDocument();
  });
});

describe('AdminCourses delete', () => {
  it('asks first, saying slots and cycles go too, and then deletes', async () => {
    const { user, coursesAdmin } = setup();
    await user.click(await screen.findByRole('button', { name: 'Editar Salsa · Básico' }));
    await user.click(screen.getByRole('button', { name: 'Eliminar curso' }));
    expect(screen.getByText('Se eliminarán también sus horarios y sus ciclos. ¿Eliminar este curso?')).toBeInTheDocument();
    expect(coursesAdmin.removeCourse).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(coursesAdmin.removeCourse).toHaveBeenCalledWith('c-1'));
  });
});

describe('AdminCourses cycles', () => {
  const december = { startsOn: '2026-12-01', endsOn: '2026-12-31' };
  const withDays = { catalog: { ...CATALOG, courseSlots: THREE_DAYS } };

  async function openCycles(options) {
    const context = setup({ ...withDays, ...options });
    await context.user.click(await screen.findByRole('button', { name: 'Editar Salsa · Básico' }));
    return context;
  }

  it('proposes the first cycle of the course when there is none', async () => {
    const { user } = await openCycles();
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('2026-11-02');
    expect(screen.getByLabelText('Fin del ciclo')).toHaveValue('2026-11-30');
  });

  it('proposes the next calendar month after the latest cycle and counts its classes', async () => {
    const { user, coursesAdmin } = await openCycles({
      cycles: [{
        id: 'y-1', courseId: 'c-1', startsOn: '2026-11-02', endsOn: '2026-11-30',
      }],
    });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('Fin del ciclo')).toHaveValue('2026-12-31');
    expect(screen.getByRole('status')).toHaveTextContent('13 clases');
    // Moving the start earlier is allowed and adds the Monday 2026-11-30.
    type('Inicio del ciclo', '2026-11-30');
    expect(screen.getByRole('status')).toHaveTextContent('14 clases');
    await user.click(within(screen.getByRole('form', { name: 'Ciclo' })).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.createCycle).toHaveBeenCalledWith('c-1', {
      startsOn: '2026-11-30', endsOn: '2026-12-31',
    }));
  });

  it('subtracts a holiday from the class count and lists it', async () => {
    const { user } = await openCycles({
      catalog: { ...CATALOG, courseSlots: THREE_DAYS, holidays: [{ day: '2026-12-25', name: 'Navidad' }] },
      cycles: [{
        id: 'y-1', courseId: 'c-1', startsOn: '2026-11-02', endsOn: '2026-11-30',
      }],
    });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(screen.getByRole('status')).toHaveTextContent('12 clases');
    expect(screen.getByRole('status')).toHaveTextContent('Navidad');
  });

  it('shows the class count of a stored cycle', async () => {
    await openCycles({ cycles: [{ id: 'y-2', courseId: 'c-1', ...december }] });
    expect(await screen.findByText('13 clases')).toBeInTheDocument();
  });

  it('says a cycle crosses another one of the course', async () => {
    const { user } = await openCycles({ admin: { createCycle: vi.fn(async () => fail('OVERLAP')) } });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    await user.click(within(screen.getByRole('form', { name: 'Ciclo' })).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Se cruza con otro ciclo de este curso');
  });

  it('deletes a cycle', async () => {
    const { user, coursesAdmin } = await openCycles({ cycles: [{ id: 'y-2', courseId: 'c-1', ...december }] });
    await user.click(await screen.findByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(coursesAdmin.removeCycle).toHaveBeenCalledWith('y-2'));
  });
});

describe('AdminCourses without a backend', () => {
  it('renders only its heading', () => {
    render(
      <BackendContext.Provider value={{ enabled: false, services: null }}>
        <AdminCourses />
      </BackendContext.Provider>,
    );
    expect(screen.getByRole('heading', { name: 'Cursos' })).toBeInTheDocument();
  });
});
