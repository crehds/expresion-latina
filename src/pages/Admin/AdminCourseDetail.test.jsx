import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import AdminCourseDetail from './AdminCourseDetail';

const ok = (data = null) => ({ ok: true, data });
const fail = (code) => ({ ok: false, code });
const slotRow = (id, weekday, start = '19:00:00', end = '20:30:00') => ({
  id, course_id: 'c-1', weekday, starts_at: start, ends_at: end,
});

const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
  teachers: [{ id: 't-1', name: 'Ana Pérez' }, { id: 't-2', name: 'Luis Soto' }],
  teacherGenres: [],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  holidays: [],
  courses: [],
  courseSlots: [slotRow('s-1', 1), slotRow('s-2', 3), slotRow('s-3', 5)],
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
const DECEMBER = {
  id: 'y-2', courseId: 'c-1', startsOn: '2026-12-01', endsOn: '2026-12-31',
};
const NOVEMBER = {
  id: 'y-1', courseId: 'c-1', startsOn: '2026-11-02', endsOn: '2026-11-30',
};

function setup({
  catalog = CATALOG, courses = [COURSE], cycles = [], admin = {}, path = '/admin/courses/c-1',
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
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/courses/:courseId" element={<AdminCourseDetail />} />
          <Route path="/admin/courses" element={<p>Lista de cursos</p>} />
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
const section = (name) => screen.getByRole('region', { name });

beforeEach(() => {
  // Only the clock: timers stay real so waitFor and userEvent keep working.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-29T15:00:00Z') });
});
afterEach(() => vi.useRealTimers());

describe('AdminCourseDetail', () => {
  it('shows the course name, its data and a link back to the list', async () => {
    setup();
    expect(await screen.findByRole('heading', { name: 'Salsa · Básico' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a cursos' })).toHaveAttribute('href', '/admin/courses');
    const data = section('Datos');
    expect(within(data).getByLabelText('Género')).toHaveValue('salsa');
    expect(within(data).getByLabelText('Profesor')).toHaveValue('t-1');
    expect(within(data).getByLabelText('Sala')).toHaveValue('sala-1');
    expect(within(data).getByLabelText('Nivel (opcional)')).toHaveValue('Básico');
    expect(within(data).getByLabelText('Mensualidad en soles (opcional)')).toHaveValue(120);
    expect(within(data).getByLabelText('Inicio')).toHaveValue('2026-11-02');
  });

  it('says so when the course does not exist, and links back', async () => {
    setup({ path: '/admin/courses/zzz' });
    expect(await screen.findByText('No encontramos este curso.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a cursos' })).toBeInTheDocument();
  });

  it('shows a loading message first and an error when the load fails', async () => {
    setup({ admin: { listCourses: vi.fn(async () => fail('NETWORK')) } });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando');
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar');
  });
});

describe('AdminCourseDetail slots', () => {
  it('shows Mon, Wed and Fri 19:00-20:30 as one row with three chips', async () => {
    setup();
    const slots = await screen.findByRole('region', { name: 'Horarios' });
    expect(within(slots).getAllByRole('group', { name: 'Días' })).toHaveLength(1);
    expect(within(slots).getByRole('checkbox', { name: 'Lun' })).toBeChecked();
    expect(within(slots).getByRole('checkbox', { name: 'Mar' })).not.toBeChecked();
    expect(within(slots).getByRole('checkbox', { name: 'Mié' })).toBeChecked();
    expect(within(slots).getByRole('checkbox', { name: 'Vie' })).toBeChecked();
    expect(within(slots).getByLabelText('Desde')).toHaveValue('19:00');
    expect(within(slots).getByLabelText('Hasta')).toHaveValue('20:30');
  });

  it('saves the data and the ungrouped rows with one button, keeping the ids', async () => {
    const { user, coursesAdmin } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    await user.click(screen.getByRole('checkbox', { name: 'Vie' }));
    await user.click(screen.getByRole('checkbox', { name: 'Mar' }));
    type('Hasta', '21:00');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(coursesAdmin.saveSlots).toHaveBeenCalledWith('c-1', [
      {
        id: 's-1', weekday: 1, startsAt: '19:00', endsAt: '21:00',
      },
      { weekday: 2, startsAt: '19:00', endsAt: '21:00' },
      {
        id: 's-2', weekday: 3, startsAt: '19:00', endsAt: '21:00',
      },
    ]));
    expect(coursesAdmin.updateCourse).toHaveBeenCalledWith('c-1', expect.objectContaining({
      genreId: 'salsa', teacherId: 't-1', level: 'Básico', monthlyPrice: 120,
    }));
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
  });

  it('adds a range as a new row and removes one', async () => {
    const { user, coursesAdmin } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    await user.click(screen.getByRole('button', { name: 'Agregar rango' }));
    const groups = screen.getAllByRole('group', { name: 'Días' });
    expect(groups).toHaveLength(2);
    await user.click(within(groups[1]).getByRole('checkbox', { name: 'Sáb' }));
    fireEvent.change(screen.getAllByLabelText('Desde')[1], { target: { value: '10:00' } });
    fireEvent.change(screen.getAllByLabelText('Hasta')[1], { target: { value: '11:00' } });
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(coursesAdmin.saveSlots).toHaveBeenCalledWith('c-1', expect.arrayContaining([
      { weekday: 6, startsAt: '10:00', endsAt: '11:00' },
    ])));
    await user.click(screen.getAllByRole('button', { name: 'Quitar rango' })[1]);
    expect(screen.getAllByRole('group', { name: 'Días' })).toHaveLength(1);
  });

  it('refuses a row with no day, an end before the start and a repeated day and start', async () => {
    const { user, coursesAdmin } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    await user.click(screen.getByRole('button', { name: 'Agregar rango' }));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(screen.getByText('Elige al menos un día.')).toBeInTheDocument();
    expect(screen.getByText('La hora de fin va después de la de inicio.')).toBeInTheDocument();
    const second = screen.getAllByRole('group', { name: 'Días' })[1];
    await user.click(within(second).getByRole('checkbox', { name: 'Lun' }));
    fireEvent.change(screen.getAllByLabelText('Desde')[1], { target: { value: '19:00' } });
    fireEvent.change(screen.getAllByLabelText('Hasta')[1], { target: { value: '20:00' } });
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(screen.getByText('Este día y hora de inicio ya están en otro rango.')).toBeInTheDocument();
    expect(coursesAdmin.saveSlots).not.toHaveBeenCalled();
    expect(coursesAdmin.updateCourse).not.toHaveBeenCalled();
  });

  it('refuses a course without any range, a missing genre and a long level', async () => {
    const { user, coursesAdmin } = setup();
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    await user.click(screen.getByRole('button', { name: 'Quitar rango' }));
    await user.selectOptions(screen.getByLabelText('Género'), '');
    type('Nivel (opcional)', 'x'.repeat(61));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(screen.getByText('Agrega al menos un rango de horario.')).toBeInTheDocument();
    expect(screen.getByText('Elige un género.')).toBeInTheDocument();
    expect(screen.getByText('El nivel admite hasta 60 caracteres.')).toBeInTheDocument();
    expect(coursesAdmin.updateCourse).not.toHaveBeenCalled();
  });

  it('warns about a clash in the same room without blocking the save', async () => {
    const other = {
      ...COURSE, id: 'c-2', genreId: 'bachata', level: null,
    };
    const { user, coursesAdmin } = setup({
      catalog: {
        ...CATALOG,
        courseSlots: [...CATALOG.courseSlots, { ...slotRow('s-9', 1, '20:00:00', '21:00:00'), course_id: 'c-2' }],
      },
      courses: [COURSE, other],
    });
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    expect(screen.getByText(/Se cruza con otro curso en la misma sala/)).toBeInTheDocument();
    expect(screen.getByText('Bachata, Lunes 19:00-20:30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(coursesAdmin.saveSlots).toHaveBeenCalled());
  });

  it('shows the fixed message of a failed save', async () => {
    const { user } = setup({ admin: { updateCourse: vi.fn(async () => fail('FORBIDDEN')) } });
    await screen.findByRole('heading', { name: 'Salsa · Básico' });
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso');
  });
});

describe('AdminCourseDetail summary', () => {
  it('counts the classes of the current cycle and says the next class', async () => {
    vi.setSystemTime(new Date('2026-12-02T15:00:00Z')); // Wed 2 Dec 10:00 in Lima
    setup({ cycles: [DECEMBER] });
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    expect(await within(summary).findByText(/13 clases/)).toBeInTheDocument();
    expect(summary).toHaveTextContent('1 de diciembre de 2026');
    expect(summary).toHaveTextContent('Próxima clase');
    expect(summary).toHaveTextContent('2 de diciembre de 2026');
    expect(summary).toHaveTextContent('19:00');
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

  it('says there is no class ahead when the course has no cycle', async () => {
    setup();
    const summary = await screen.findByRole('region', { name: 'Resumen' });
    expect(await within(summary).findByText('Este curso no tiene un ciclo vigente.')).toBeInTheDocument();
    expect(summary).toHaveTextContent('No hay una próxima clase.');
  });
});

describe('AdminCourseDetail cycles', () => {
  const cyclesSection = () => section('Ciclos');
  const form = () => screen.getByRole('form', { name: 'Ciclo' });

  it('lists the cycles with dates, class count and holidays', async () => {
    setup({
      catalog: { ...CATALOG, holidays: [{ day: '2026-12-25', name: 'Navidad' }] },
      cycles: [NOVEMBER, DECEMBER],
    });
    const row = await screen.findByRole('row', { name: /1 de diciembre de 2026/ });
    expect(within(row).getByText('12 clases')).toBeInTheDocument();
    expect(within(row).getByText(/Navidad/)).toBeInTheDocument();
    expect(cyclesSection()).toBeInTheDocument();
  });

  it('proposes the first cycle of the course when there is none', async () => {
    const { user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('2026-11-02');
    expect(screen.getByLabelText('Fin del ciclo')).toHaveValue('2026-11-30');
  });

  it('proposes the next month, counts live, allows an earlier start and saves', async () => {
    const { user, coursesAdmin } = setup({ cycles: [NOVEMBER] });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    expect(screen.getByLabelText('Inicio del ciclo')).toHaveValue('2026-12-01');
    expect(within(form()).getByRole('status')).toHaveTextContent('13 clases');
    type('Inicio del ciclo', '2026-11-30');
    expect(within(form()).getByRole('status')).toHaveTextContent('14 clases');
    await user.click(within(form()).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.createCycle).toHaveBeenCalledWith('c-1', {
      startsOn: '2026-11-30', endsOn: '2026-12-31',
    }));
  });

  it('edits a cycle', async () => {
    const { user, coursesAdmin } = setup({ cycles: [DECEMBER] });
    await user.click(await screen.findByRole('button', { name: 'Editar ciclo del 1 de diciembre de 2026' }));
    type('Fin del ciclo', '2026-12-20');
    await user.click(within(form()).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(coursesAdmin.updateCycle).toHaveBeenCalledWith('y-2', {
      startsOn: '2026-12-01', endsOn: '2026-12-20',
    }));
  });

  it('says a cycle crosses another one of the course', async () => {
    const { user } = setup({ admin: { createCycle: vi.fn(async () => fail('OVERLAP')) } });
    await user.click(await screen.findByRole('button', { name: 'Agregar ciclo' }));
    await user.click(within(form()).getByRole('button', { name: 'Guardar' }));
    expect(await within(form()).findByRole('alert')).toHaveTextContent('Se cruza con otro ciclo de este curso');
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
