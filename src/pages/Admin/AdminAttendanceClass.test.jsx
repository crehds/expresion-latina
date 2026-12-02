import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import BackendContext from '../../shared/backend/BackendContext';
import { CATALOG, COURSES, catalogServices } from '../../features/subscriptions/ui/planFixtures.testutil';
import AdminAttendanceClass from './AdminAttendanceClass';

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

const ok2 = (data) => ({ ok: true, data });
const LIBRE = {
  memberId: 'm-1',
  fullName: 'Gabriela Neyra Arce',
  classDate: '2026-12-07',
  startTime: '19:00',
  endTime: '20:30',
  genreId: 'salsa',
  roomKey: 'sala-1',
  genreName: 'Salsa',
  roomLabel: 'Sala 1',
};
// Salsa with its teacher and room, so a pase libre confirmation can be matched to the class.
const withTeacher = () => {
  const services = catalogServices();
  services.catalog.loadCatalog = vi.fn(async () => ok2({
    ...CATALOG, teachers: [{ id: 't-1', name: 'Valeria Montoya Ríos' }], rooms: [{ id: 'r-1', name: 'Sala 1' }],
  }));
  services.coursesAdmin.listCourses = vi.fn(async () => ok2(
    COURSES.map((c) => ({ ...c, teacherId: 't-1', roomId: 'r-1' })),
  ));
  return services;
};

function setup({
  roster = ROSTER, now = AFTER_END, overrides = {}, libre = [LIBRE],
} = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  const courseAttendance = {
    roster: vi.fn(async () => ok(roster)),
    markAbsence: vi.fn(async () => ok()),
    clearAbsence: vi.fn(async () => ok()),
    ...overrides,
  };
  const attendance = { listUpcomingConfirmations: vi.fn(async () => ok2(libre)) };
  render(
    <BackendContext.Provider
      value={{ enabled: true, services: { ...withTeacher(), courseAttendance, attendance } }}
    >
      <MemoryRouter initialEntries={[PATH]}>
        <Routes>
          <Route path="/admin/attendance/class/:courseId/:date/:startsAt" element={<AdminAttendanceClass />} />
        </Routes>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return { courseAttendance, attendance, user: userEvent.setup() };
}

afterEach(() => vi.useRealTimers());

const markButton = (name) => screen.getByRole('button', { name: `Marcar falta de ${name}` });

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
    expect(screen.getByRole('status')).toHaveTextContent('Esta clase aún no ocurre.');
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

  it('shows who confirmed the class with the pase libre, read only, and none of other classes', async () => {
    const { attendance } = setup({
      libre: [LIBRE, { ...LIBRE, fullName: 'Otra Clase', startTime: '17:00' }],
    });
    const section = await screen.findByRole('region', { name: 'Pase libre' });
    expect(within(section).getByText('Gabriela Neyra Arce')).toBeInTheDocument();
    expect(within(section).getByText('1 confirmado')).toBeInTheDocument();
    expect(within(section).queryByRole('button')).toBeNull();
    expect(screen.queryByText('Otra Clase')).toBeNull();
    expect(attendance.listUpcomingConfirmations).toHaveBeenCalledWith({
      fromDate: '2026-12-07', toDate: '2026-12-07',
    });
  });

  it('says nobody of the pase libre confirmed the class', async () => {
    setup({ libre: [] });
    const section = await screen.findByRole('region', { name: 'Pase libre' });
    expect(within(section).getByText('Nadie del pase libre confirmó esta clase.')).toBeInTheDocument();
  });
});
