import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import {
  createMemoryRouter, RouterProvider, useLocation, useNavigationType,
} from 'react-router-dom';

import academy from '../../data/__fixtures__/academy.json';
import { readyContent } from '../../features/catalog/composition/ContentProvider';
import { ContentTestProvider } from '../../features/catalog/composition/contentTestUtils';
import { occurrenceOn } from '../../features/attendance/domain/occurrences';
import { CATALOG, COURSES } from '../../features/subscriptions/ui/planFixtures.testutil';
import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminAttendance from './AdminAttendance';

// Wednesday 2026-10-21, noon in Lima (UTC-05:00): the week is Monday 19 to Sunday 25 October.
const NOW = new Date('2026-10-21T17:00:00Z');
const MONDAY = '2026-10-26';
const THURSDAY = '2026-10-22';

// A class of the schedule on that Monday, so the page's own comparison with the schedule
// finds it; the rows are built from it the way the adapter returns them.
const { getSessionsForWeekday } = readyContent(academy);
const [SESSION] = getSessionsForWeekday(1);
const OCCURRENCE = occurrenceOn(SESSION, MONDAY);

const PAGE = '/admin/attendance';
// The section of the confirmations whose class left the schedule (S14).
const CHANGED = 'Clases que cambiaron: a quién avisar';

const row = (fullName, overrides = {}, occurrence = OCCURRENCE) => ({
  memberId: `id-${fullName}`,
  fullName,
  classDate: occurrence.classDate,
  startTime: occurrence.startTime,
  endTime: occurrence.endTime,
  genreId: occurrence.genreId,
  roomKey: occurrence.roomKey,
  genreName: occurrence.genreName,
  roomLabel: occurrence.roomLabel,
  ...overrides,
});

// A confirmation for a class that is not in the schedule at any hour.
const offSchedule = (fullName, overrides = {}) => row(fullName, {
  classDate: '2026-10-23', startTime: '23:30', endTime: '00:30', ...overrides,
});

const ok = (data) => ({ ok: true, data });

// Salsa with its teacher and its room, so a course class can be matched to a confirmation.
const catalogWith = ({ holidays = [] } = {}) => ({
  catalog: {
    loadCatalog: vi.fn(async () => ok({
      ...CATALOG,
      holidays,
      teachers: [{ id: 't-1', name: 'Valeria Montoya Ríos' }],
      rooms: [{ id: 'r-1', name: 'Sala 1' }],
      classCancellations: [],
    })),
  },
  coursesAdmin: {
    listCourses: vi.fn(async () => ok(COURSES.map((c) => ({ ...c, teacherId: 't-1', roomId: 'r-1' })))),
    listCycles: vi.fn(async () => ok([])),
  },
});

// Shows what the router received on arriving somewhere else (the origin a link passes).
function Arrived() {
  const { pathname, state } = useLocation();
  return <p data-testid="arrived">{`${pathname} ${JSON.stringify(state)}`}</p>;
}

// The URL the page is at, to see the days it keeps in the search params.
function Where() {
  const { search } = useLocation();
  return <p data-testid="where" data-navigation={useNavigationType()}>{search}</p>;
}

function renderPage(
  listUpcomingConfirmations,
  {
    attendance = { listUpcomingConfirmations }, source, extra = {}, url = PAGE, bar = null,
  } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: PAGE,
        element: (
          <>
            <AdminAttendance />
            <Where />
          </>
        ),
      },
      { path: '*', element: <Arrived /> },
    ],
    { initialEntries: [url] },
  );
  return render(
    <BackendContext.Provider value={{ enabled: true, services: { attendance, ...extra } }}>
      <ContentTestProvider source={source}>
        <AdminBarContext.Provider value={bar}>
          <RouterProvider router={router} />
        </AdminBarContext.Provider>
      </ContentTestProvider>
    </BackendContext.Provider>,
  );
}

const answer = (data) => vi.fn(async () => ({ ok: true, data }));

// The page once the confirmations are read.
const loaded = () => waitFor(() => expect(screen.queryByText('Cargando las confirmaciones…')).toBeNull());

describe('AdminAttendance', () => {
  beforeEach(() => {
    // Only the clock: faking timers as well would hang the async queries.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('is a section with a level 2 heading, the frame bringing the level 1', async () => {
    renderPage(answer([row('Ana Perez')]));

    const section = screen.getByRole('region', { name: 'Asistencia' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Asistencia' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    await loaded();
  });

  it('reads the confirmations from Monday of the week to a week on from today, once', async () => {
    const list = answer([]);

    renderPage(list);

    await loaded();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({ fromDate: '2026-10-19', toDate: '2026-10-28' });
  });

  it('says it is loading until the answer comes', () => {
    renderPage(vi.fn(() => new Promise(() => {})));

    expect(screen.getByRole('status')).toHaveTextContent('Cargando las confirmaciones…');
  });

  describe('the classes of the courses, as one week', () => {
    const SUMMARY = {
      courseId: 'c-1', date: THURSDAY, startsAt: '19:00', endsAt: '20:30', enrolled: 5, absences: 1, makeups: 2,
    };
    const render1 = (extra = {}, list = answer([
      row('Gabriela Neyra', {}, {
        ...OCCURRENCE, classDate: THURSDAY, startTime: '19:00', endTime: '20:30', genreId: 'salsa', roomKey: 'sala-1',
      }),
      row('Inés Valdez', {}, {
        ...OCCURRENCE, classDate: THURSDAY, startTime: '19:00', endTime: '20:30', genreId: 'salsa', roomKey: 'sala-1',
      }),
    ])) => {
      const summaries = vi.fn(async () => ok([SUMMARY]));
      renderPage(list, {
        url: `${PAGE}?dias=${THURSDAY}`,
        extra: { ...catalogWith(extra), courseAttendance: { summaries } },
      });
      return summaries;
    };

    it('says which week it shows and counts its classes, absences and classes still to come', async () => {
      const summaries = render1();
      await screen.findByRole('list', { name: /Clases de jueves, 22 de octubre/ });
      expect(summaries).toHaveBeenCalledWith({ from: '2026-10-19', to: '2026-10-25' });
      expect(screen.getByText(/^Clases de la semana, del lunes 19 al domingo 25 de octubre\./)).toBeInTheDocument();
      const dd = (term) => screen.getAllByText(term, { selector: 'dt' })[0].nextElementSibling;
      expect(dd('Clases de la semana')).toHaveTextContent('1');
      expect(dd('Clases que aún no ocurren')).toHaveTextContent('1');
    });

    it('writes each class with its teacher, its counts and no pase libre count', async () => {
      render1();
      const list = await screen.findByRole('list', { name: /Clases de jueves, 22 de octubre/ });
      expect(within(list).getByText('19:00 a 20:30 · Salsa · Principiantes')).toBeInTheDocument();
      expect(within(list).getByText('Valeria Montoya Ríos')).toBeInTheDocument();
      expect(within(list).getByText('Aún no ocurre')).toBeInTheDocument();
      expect(within(list).getByText('Inscritos').nextElementSibling).toHaveTextContent('5');
      expect(within(list).getByText('Faltas marcadas').nextElementSibling).toHaveTextContent('Aún no');
      expect(within(list).getByText('Recuperan aquí').nextElementSibling).toHaveTextContent('2');
      expect(within(list).queryByText('Pase libre confirmados')).toBeNull();
      expect(within(list).getByRole('link', { name: 'Abrir la lista de Salsa · Principiantes, 19:00 a 20:30' }))
        .toHaveAttribute('href', `/admin/attendance/class/c-1/${THURSDAY}/19:00`);
    });

    it('says the holidays of the week have no classes', async () => {
      render1({ holidays: [{ day: '2026-10-23', name: 'Feriado' }, { day: '2026-10-24', name: 'Otro' }] });
      expect(await screen.findByText('Viernes 23 y sábado 24 de octubre: feriado, no hay clases.'))
        .toBeInTheDocument();
    });
  });

  describe('a postponed class of the week (odd/tasks/class-postponements S8)', () => {
    // Monday 19 October 19:00 moved to Thursday 22 at 13:00-14:30; its link keeps the original key.
    const MOVED = {
      courseId: 'c-1', date: '2026-10-19', startsAt: '19:00', endsAt: '20:30', enrolled: 5, absences: 0, makeups: 0, newDate: THURSDAY, newStartsAt: '13:00', newEndsAt: '14:30',
    };

    it('lists it on its new day and time, says where it came from and opens it by its original key', async () => {
      renderPage(answer([]), {
        url: `${PAGE}?dias=${THURSDAY}`,
        extra: {
          ...catalogWith(),
          courseAttendance: { summaries: vi.fn(async () => ok([MOVED])) },
        },
      });

      const list = await screen.findByRole('list', { name: /Clases de jueves, 22 de octubre/ });
      expect(within(list).getByText('13:00 a 14:30 · Salsa · Principiantes')).toBeInTheDocument();
      expect(within(list).getByText('Postergada del lunes 19.')).toBeInTheDocument();
      expect(within(list).getByRole('link', { name: 'Abrir la lista de Salsa · Principiantes, 13:00 a 14:30' }))
        .toHaveAttribute('href', '/admin/attendance/class/c-1/2026-10-19/19:00');
      expect(screen.queryByRole('button', { name: /lunes, 19 de octubre/ })).toBeNull();
    });
  });

  describe('the days of the week, one folded row each', () => {
    const SUMMARIES = [
      {
        courseId: 'c-1', date: '2026-10-19', startsAt: '18:00', endsAt: '19:00', enrolled: 5, absences: 1, makeups: 0,
      },
      {
        courseId: 'c-2', date: '2026-10-19', startsAt: '19:00', endsAt: '20:00', enrolled: 4, absences: 0, makeups: 0,
      },
      {
        courseId: 'c-1', date: '2026-10-21', startsAt: '19:00', endsAt: '20:30', enrolled: 5, absences: 0, makeups: 0,
      },
      {
        courseId: 'c-1', date: THURSDAY, startsAt: '19:00', endsAt: '20:30', enrolled: 5, absences: 0, makeups: 0,
      },
      {
        courseId: 'c-2', date: THURSDAY, startsAt: '20:30', endsAt: '21:30', enrolled: 3, absences: 0, makeups: 0,
      },
    ];
    const dayButton = (name) => screen.getByRole('button', { name: new RegExp(name) });
    const renderDays = (url = PAGE) => {
      renderPage(answer([]), {
        url,
        extra: {
          ...catalogWith(),
          courseAttendance: { summaries: vi.fn(async () => ok(SUMMARIES)) },
        },
      });
      return screen.findByRole('button', { name: /lunes, 19 de octubre/ });
    };

    it('writes the day, its summary and a button that says whether it is open', async () => {
      await renderDays();

      expect(dayButton('lunes, 19 de octubre')).toHaveTextContent('2 clases · 1 falta marcada');
      expect(dayButton('miércoles, 21 de octubre')).toHaveTextContent('miércoles, 21 de octubre · hoy');
      expect(dayButton('miércoles, 21 de octubre')).toHaveTextContent('1 clase · aún no ocurre');
      expect(dayButton('jueves, 22 de octubre')).toHaveTextContent('2 clases · aún no ocurren');
    });

    it('opens today and folds every other day when the URL names none', async () => {
      await renderDays();

      expect(dayButton('miércoles, 21 de octubre')).toHaveAttribute('aria-expanded', 'true');
      expect(dayButton('lunes, 19 de octubre')).toHaveAttribute('aria-expanded', 'false');
      expect(dayButton('jueves, 22 de octubre')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByRole('list', { name: /Clases de miércoles, 21 de octubre/ })).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: /Clases de lunes, 19 de octubre/ })).toBeNull();
      expect(screen.queryByRole('list', { name: /Clases de jueves, 22 de octubre/ })).toBeNull();
      expect(screen.getByTestId('where').textContent).toBe('');
    });

    it('opens a folded day on its button, keeps it in the URL and folds it again', async () => {
      await renderDays();

      fireEvent.click(dayButton('jueves, 22 de octubre'));

      expect(dayButton('jueves, 22 de octubre')).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('list', { name: /Clases de jueves, 22 de octubre/ })).toBeInTheDocument();
      expect(screen.getByTestId('where')).toHaveTextContent('?dias=2026-10-21,2026-10-22');

      fireEvent.click(dayButton('jueves, 22 de octubre'));

      expect(dayButton('jueves, 22 de octubre')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByTestId('where')).toHaveTextContent('?dias=2026-10-21');
    });

    it('keeps no open day in the URL when the last one is folded, and today does not come back', async () => {
      await renderDays();

      fireEvent.click(dayButton('miércoles, 21 de octubre'));

      expect(dayButton('miércoles, 21 de octubre')).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByTestId('where').textContent).toBe('?dias=');
    });

    it('opens the days the URL names and only those, so coming back finds the page as it was', async () => {
      await renderDays(`${PAGE}?dias=2026-10-19,2026-10-22`);

      expect(dayButton('lunes, 19 de octubre')).toHaveAttribute('aria-expanded', 'true');
      expect(dayButton('jueves, 22 de octubre')).toHaveAttribute('aria-expanded', 'true');
      expect(dayButton('miércoles, 21 de octubre')).toHaveAttribute('aria-expanded', 'false');
    });

    it('replaces the history entry instead of adding one', async () => {
      await renderDays();

      fireEvent.click(dayButton('jueves, 22 de octubre'));

      expect(screen.getByTestId('where')).toHaveAttribute('data-navigation', 'REPLACE');
    });

    it('passes the page, with its open days, as the origin of the "Abrir lista" links', async () => {
      await renderDays(`${PAGE}?dias=2026-10-22`);

      const list = screen.getByRole('list', { name: /Clases de jueves, 22 de octubre/ });
      fireEvent.click(within(list).getAllByRole('link', { name: /^Abrir la lista de/ })[0]);

      expect(screen.getByTestId('arrived')).toHaveTextContent(
        '/admin/attendance/class/c-1/2026-10-22/19:00 '
        + '{"back":{"to":"/admin/attendance?dias=2026-10-22","label":"Asistencia de la semana"}}',
      );
    });
  });

  describe('Clases que cambiaron (S14)', () => {
    // The people of the directory: the accounts of the confirmations, but Dani's, have a person.
    const peopleAdmin = () => ({
      personIdsOf: vi.fn(async (accountIds) => ok(['Ana Perez', 'Beto Ruiz', 'Carla Soto']
        .map((name) => ({ id: `p-${name.split(' ')[0]}`, accountId: `id-${name}` }))
        .filter((p) => accountIds.includes(p.accountId)))),
    });
    const withPeople = (extra = {}) => ({ extra: { peopleAdmin: peopleAdmin(), ...extra } });

    it('groups by class what left the schedule, folded, each name a link to the person file', async () => {
      renderPage(answer([
        row('Ana Perez'),
        offSchedule('Beto Ruiz', { email: 'beto@example.test', phone: '+51 999 888 777' }),
        offSchedule('Carla Soto'),
        offSchedule('Dani Paz', { classDate: '2026-10-22' }),
      ]), withPeople());

      const section = await screen.findByRole('region', { name: CHANGED });
      expect(within(section).getByText('Ya no están en el horario · 2 clases · 3 personas')).toBeInTheDocument();
      expect(within(section).getByText('1 persona')).toBeInTheDocument();
      expect(within(section).getByText('2 personas')).toBeInTheDocument();
      expect(within(section).getByText('22 de octubre de 2026 · 23:30 a 00:30 · Sala 1')).toBeInTheDocument();
      // All folded at first: no name is shown until its class opens.
      expect(within(section).queryByRole('link')).toBeNull();
      within(section).getAllByRole('button', { expanded: false }).forEach((b) => fireEvent.click(b));
      expect(within(section).getByRole('link', { name: 'Beto Ruiz' }))
        .toHaveAttribute('href', '/admin/people/p-Beto');
      // Dani's account has no person: plain text.
      expect(within(section).getByText('Dani Paz').closest('a')).toBeNull();
      expect(within(section).getByRole('button', { name: /^Copiar nombres de .*, viernes, 23 de octubre, 23:30$/ }))
        .toBeInTheDocument();
      expect(section.innerHTML).not.toMatch(/\/admin\/members/);
      expect(section.innerHTML).not.toMatch(/beto@example\.test|999 888 777|mailto:|tel:/);
    });

    it('leaves a confirmation that still matches the schedule out of it', async () => {
      renderPage(answer([row('Ana Perez'), offSchedule('Beto Ruiz')]));

      const mismatch = await screen.findByRole('region', { name: CHANGED });
      fireEvent.click(within(mismatch).getByRole('button', { expanded: false }));
      expect(within(mismatch).getByText('Beto Ruiz')).toBeInTheDocument();
      expect(within(mismatch).queryByText('Ana Perez')).not.toBeInTheDocument();
    });

    it('reads the people once and passes the page as the origin of a name link', async () => {
      const { extra } = withPeople();
      renderPage(answer([offSchedule('Beto Ruiz')]), { extra, url: `${PAGE}?dias=2026-10-21` });
      const mismatch = await screen.findByRole('region', { name: CHANGED });
      fireEvent.click(within(mismatch).getByRole('button', { expanded: false }));

      fireEvent.click(await within(mismatch).findByRole('link', { name: 'Beto Ruiz' }));

      expect(screen.getByTestId('arrived')).toHaveTextContent(
        '/admin/people/p-Beto {"back":{"to":"/admin/attendance?dias=2026-10-21","label":"Volver a asistencia"}}',
      );
      expect(extra.peopleAdmin.personIdsOf).toHaveBeenCalledTimes(1);
    });

    it('asks only for the people of the confirmations that left the schedule', async () => {
      const { extra } = withPeople();
      renderPage(answer([row('Ana Perez'), offSchedule('Carla Soto'), offSchedule('Beto Ruiz')]), { extra });
      await screen.findByRole('region', { name: CHANGED });

      await waitFor(() => expect(extra.peopleAdmin.personIdsOf)
        .toHaveBeenCalledWith(['id-Beto Ruiz', 'id-Carla Soto']));
    });

    it('shows every name as plain text when the people cannot be read', async () => {
      const extra = { peopleAdmin: { personIdsOf: vi.fn(async () => ({ ok: false, code: 'UNKNOWN' })) } };
      renderPage(answer([offSchedule('Beto Ruiz')]), { extra });
      const mismatch = await screen.findByRole('region', { name: CHANGED });
      fireEvent.click(within(mismatch).getByRole('button', { expanded: false }));

      expect(within(mismatch).getByText('Beto Ruiz')).toBeInTheDocument();
      expect(within(mismatch).queryByRole('link')).toBeNull();
    });

    it('shows nothing when no confirmation left the schedule', async () => {
      renderPage(answer([row('Ana Perez')]));

      await loaded();
      expect(screen.queryByRole('region', { name: CHANGED })).not.toBeInTheDocument();
    });

    describe('a class of a cycle that starts later this week (S13)', () => {
      // Wednesday 2026-10-28 is the last day of the window; today, the 21st, has no class.
      const [wednesday] = getSessionsForWeekday(3);
      const LATER = '2026-10-28';
      const source = {
        ...academy,
        sessions: [{
          id: `late:${LATER}`,
          date: LATER,
          dayId: wednesday.day.id,
          slotId: wednesday.slot.id,
          genreId: wednesday.genre.id,
          teacherId: wednesday.teacher?.id ?? null,
          level: null,
          room: wednesday.room,
        }],
      };
      const later = occurrenceOn(wednesday, LATER);

      it('does not list its valid confirmation as no longer matching, and still lists a real mismatch', async () => {
        renderPage(
          answer([row('Ana Perez', {}, later), row('Beto Ruiz', {}, occurrenceOn(wednesday, '2026-10-21'))]),
          { source },
        );
        const mismatch = await screen.findByRole('region', { name: CHANGED });
        fireEvent.click(within(mismatch).getByRole('button', { expanded: false }));
        expect(within(mismatch).getByText('Beto Ruiz')).toBeInTheDocument();
        expect(within(mismatch).queryByText('Ana Perez')).not.toBeInTheDocument();
      });
    });
  });

  describe('when the read fails', () => {
    const failing = () => vi.fn(async () => ({ ok: false, code: 'NETWORK' }));

    it('shows a fixed alert, with nothing of the code, and a way to try again', async () => {
      renderPage(failing());

      expect(await screen.findByRole('alert'))
        .toHaveTextContent('No pudimos cargar las confirmaciones de asistencia.');
      expect(screen.queryByText(/NETWORK/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    });

    it('reads again on retry and then shows what changed', async () => {
      const list = vi.fn()
        .mockResolvedValueOnce({ ok: false, code: 'UNKNOWN' })
        .mockResolvedValueOnce({ ok: true, data: [offSchedule('Beto Ruiz')] });
      renderPage(list);
      fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

      fireEvent.click(await screen.findByRole('button', { expanded: false }));
      expect(await screen.findByText('Beto Ruiz')).toBeInTheDocument();
      expect(list).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('fails the same way when the adapter rejects', async () => {
      renderPage(vi.fn(async () => { throw new Error('boom'); }));

      expect(await screen.findByRole('alert'))
        .toHaveTextContent('No pudimos cargar las confirmaciones de asistencia.');
    });
  });

  // flagScheduleMismatch fails for the whole list on one malformed row, on purpose.
  describe('when the confirmations cannot be compared with the schedule (P3)', () => {
    it.each([
      ['a start time with seconds', { startTime: '19:00:30' }],
      ['a date that is no calendar day', { classDate: '2026-02-30' }],
    ])('says so, with no mismatch section, for %s', async (_label, bad) => {
      renderPage(answer([row('Ana Perez'), row('Beto Ruiz', bad)]));

      expect(await screen.findByRole('alert'))
        .toHaveTextContent('No pudimos comparar las confirmaciones con el horario actual.');
      expect(screen.queryByRole('region', { name: CHANGED })).not.toBeInTheDocument();
    });

    it('does not echo the bad value', async () => {
      renderPage(answer([row('Beto Ruiz', { classDate: 'internal-detail-7' })]));

      await screen.findByRole('alert');
      expect(document.body.innerHTML).not.toMatch(/internal-detail-7/);
    });

    it('does not raise the alert for a list that compares fine', async () => {
      renderPage(answer([row('Ana Perez')]));

      await loaded();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('renders nothing, asking for nothing, without an attendance adapter', () => {
    const { container } = renderPage(vi.fn(), { attendance: null });

    expect(container.querySelector('section')).toBeNull();
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminAttendance on a phone', () => {
  it('puts the title in the top bar, and none in the page', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    renderPage(answer([]), { bar });

    expect(within(bar).getByRole('heading', { level: 1, name: 'Asistencia' })).toBeInTheDocument();
    const page = screen.getByRole('region', { name: 'Asistencia' });
    expect(within(page).queryByRole('heading', { level: 2, name: 'Asistencia' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Cargando las confirmaciones…')).toBeNull());
  });
});
