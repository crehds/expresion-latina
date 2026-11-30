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

  it('opens the quick create prefilled with the date, weekday and times of a slot', async () => {
    setup({ courses: [] });
    await screen.findByTestId('week-calendar');
    act(() => calendar.props.onSelectSlot({ start: at(4, 19), end: at(4, 20, 30) }));
    expect(await screen.findByRole('heading', { name: 'Nuevo curso' })).toBeInTheDocument();
    expect(screen.getByLabelText('Inicio')).toHaveValue('2026-11-04');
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
    expect(screen.getByLabelText('Inicio')).toHaveValue('');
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

  it('asks only for the essentials', async () => {
    await openNew();
    ['Género', 'Profesor', 'Nivel (opcional)', 'Inicio', 'Desde', 'Hasta'].forEach((label) => {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    });
    expect(screen.getByRole('group', { name: 'Días' })).toBeInTheDocument();
    ['Nota (opcional)', 'Mensualidad en soles (opcional)', 'Fin (opcional)'].forEach((label) => {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    });
    expect(screen.queryByLabelText('Sala')).not.toBeInTheDocument(); // the only room is implied
  });

  it('asks for the room when the academy has several', async () => {
    await openNew({ catalog: { ...CATALOG, rooms: [...CATALOG.rooms, { id: 'sala-2', name: 'Sala 2' }] } });
    expect(screen.getByLabelText('Sala')).toHaveValue('');
  });

  it('asks for what is missing', async () => {
    const { user, coursesAdmin } = await openNew();
    await user.click(screen.getByRole('button', { name: 'Crear y abrir' }));
    expect(screen.getByText('Elige un género.')).toBeInTheDocument();
    expect(screen.getByText('Indica una fecha de inicio válida.')).toBeInTheDocument();
    expect(screen.getByText('Elige al menos un día.')).toBeInTheDocument();
    expect(screen.getByText('La hora de fin va después de la de inicio.')).toBeInTheDocument();
    expect(coursesAdmin.createCourse).not.toHaveBeenCalled();
  });

  it('refuses a level longer than 60 characters', async () => {
    const { user } = await openNew();
    type('Nivel (opcional)', 'x'.repeat(61));
    await user.click(screen.getByRole('button', { name: 'Crear y abrir' }));
    expect(screen.getByText('El nivel admite hasta 60 caracteres.')).toBeInTheDocument();
  });

  it('creates the course with its slots and opens its detail page', async () => {
    const { user, coursesAdmin } = await openNew();
    await user.selectOptions(screen.getByLabelText('Género'), 'salsa');
    await user.selectOptions(screen.getByLabelText('Profesor'), 't-1');
    type('Nivel (opcional)', ' Básico ');
    type('Inicio', '2026-11-02');
    await user.click(screen.getByRole('checkbox', { name: 'Lun' }));
    await user.click(screen.getByRole('checkbox', { name: 'Mié' }));
    type('Desde', '19:00');
    type('Hasta', '20:00');
    await user.click(screen.getByRole('button', { name: 'Crear y abrir' }));
    await waitFor(() => expect(coursesAdmin.createCourse).toHaveBeenCalledWith({
      genreId: 'salsa',
      teacherId: 't-1',
      roomId: 'sala-1',
      level: 'Básico',
      note: null,
      monthlyPrice: null,
      startsOn: '2026-11-02',
      endsOn: null,
    }, [
      { weekday: 1, startsAt: '19:00', endsAt: '20:00' },
      { weekday: 3, startsAt: '19:00', endsAt: '20:00' },
    ]));
    expect(await screen.findByText('Detalle de c-9')).toBeInTheDocument();
  });

  it('stays in the panel and shows the message when the create fails', async () => {
    const { user } = await openNew({ admin: { createCourse: vi.fn(async () => fail('FORBIDDEN')) } });
    await user.selectOptions(screen.getByLabelText('Género'), 'salsa');
    type('Inicio', '2026-11-02');
    await user.click(screen.getByRole('checkbox', { name: 'Lun' }));
    type('Desde', '19:00');
    type('Hasta', '20:00');
    await user.click(screen.getByRole('button', { name: 'Crear y abrir' }));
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
