import {
  fireEvent, render, screen, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { getSessionsForWeekday } from '../../data/selectors';
import { ContentTestProvider } from '../../features/catalog/composition/contentTestUtils';
import { occurrenceOn } from '../../features/attendance/domain/occurrences';
import BackendContext from '../../shared/backend/BackendContext';
import { addDays, weekdayOf } from '../../shared/limaCalendar';
import AdminAttendance from './AdminAttendance';

// Wednesday 2026-10-21, noon in Lima (UTC-05:00): the window is 21 to 28 October.
const NOW = new Date('2026-10-21T17:00:00Z');
const MONDAY = '2026-10-26';
const THURSDAY = '2026-10-22';

// A class of the real schedule on that Monday, so the page's own comparison with the
// schedule finds it; the rows are built from it the way the adapter returns them.
const [SESSION] = getSessionsForWeekday(1);
const OCCURRENCE = occurrenceOn(SESSION, MONDAY);
// Another class, of another genre and teacher, on another day of the window.
const OTHER_SESSION = getSessionsForWeekday(4).find((session) => (
  session.genre.id !== SESSION.genre.id
  && session.teacher && session.teacher.id !== SESSION.teacher.id
));
const OTHER = occurrenceOn(OTHER_SESSION, THURSDAY);

// Every class the schedule holds from the 21st to the 28th, both included.
const SCHEDULED = Array.from({ length: 8 }, (_, day) => addDays('2026-10-21', day))
  .flatMap((date) => getSessionsForWeekday(weekdayOf(date)));

const LINE = '26 de octubre de 2026 · 18:00 a 19:00 · Sala 1';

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

// Two people in the Monday class and one in the Thursday one.
const WEEK = [row('Luis Soto'), row('Ana Perez'), row('Carla Díaz', {}, OTHER)];

function renderPage(
  listUpcomingConfirmations,
  { attendance = { listUpcomingConfirmations } } = {},
) {
  return render(
    <BackendContext.Provider value={{ enabled: true, services: { attendance } }}>
      <ContentTestProvider>
        <AdminAttendance />
      </ContentTestProvider>
    </BackendContext.Provider>,
  );
}

const answer = (data) => vi.fn(async () => ({ ok: true, data }));

// The one-line summary of a closed group, which opens it when clicked.
const groupSummary = (start) => screen.getByText((text, element) => element.tagName === 'SUMMARY'
  && element.classList.contains('disclosure__summary') && text.startsWith(start));
const groupTitles = () => [...document.querySelectorAll('.attendee-list__group > details > summary')]
  .map((summary) => summary.textContent);

describe('AdminAttendance', () => {
  beforeEach(() => {
    // Only the clock: faking timers as well would hang the async queries.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    window.localStorage.clear();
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
    await screen.findByText('Ana Perez');
  });

  it('reads the week from today in Lima to seven days on, once', async () => {
    const list = answer([]);

    renderPage(list);

    await screen.findByText('Nadie ha confirmado todavía.');
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({ fromDate: '2026-10-21', toDate: '2026-10-28' });
  });

  it('says it is loading until the answer comes', () => {
    renderPage(vi.fn(() => new Promise(() => {})));

    expect(screen.getByRole('status')).toHaveTextContent('Cargando las confirmaciones…');
    expect(screen.queryByText('Nadie ha confirmado todavía.')).not.toBeInTheDocument();
  });

  describe('grouping', () => {
    it('groups the classes by day by default, each group closed behind a one-line summary', async () => {
      renderPage(answer(WEEK));

      await screen.findByText('Ana Perez');
      expect(screen.getByRole('group', { name: 'Agrupar por' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: 'Día' })).toBeChecked();
      // Six days of the window hold classes; Saturday and Sunday hold none.
      expect(groupTitles()).toEqual([
        'miércoles, 21 de octubre · 3 clases · 0 personas',
        'jueves, 22 de octubre · 3 clases · 1 persona',
        'viernes, 23 de octubre · 3 clases · 0 personas',
        'lunes, 26 de octubre · 3 clases · 2 personas',
        'martes, 27 de octubre · 3 clases · 0 personas',
        'miércoles, 28 de octubre · 3 clases · 0 personas',
      ]);
      expect(screen.getByText(LINE)).not.toBeVisible();

      await userEvent.click(groupSummary('lunes, 26 de octubre'));

      expect(screen.getByText(LINE)).toBeVisible();
    });

    it('groups the same classes by genre', async () => {
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      await userEvent.click(screen.getByRole('radio', { name: 'Género' }));

      const genres = new Set(SCHEDULED.map((session) => session.genre.name));
      expect(groupTitles()).toHaveLength(genres.size);
      const sameGenre = SCHEDULED.filter((session) => session.genre.id === SESSION.genre.id).length;
      expect(groupTitles()).toContain(`${SESSION.genre.name} · ${sameGenre} clases · 2 personas`);
      await userEvent.click(groupSummary(`${SESSION.genre.name} ·`));
      expect(screen.getByText(LINE)).toBeVisible();
    });

    it('groups the same classes by teacher, and gathers the classes without one', async () => {
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      await userEvent.click(screen.getByRole('radio', { name: 'Profesor' }));

      const sameTeacher = SCHEDULED.filter((session) => session.teacher?.id === SESSION.teacher.id);
      expect(groupTitles())
        .toContain(`${SESSION.teacher.name} · ${sameTeacher.length} clases · 2 personas`);
      const withNobody = SCHEDULED.filter((session) => !session.teacher).length;
      expect(groupTitles()).toContain(`Sin profesor asignado · ${withNobody} clases · 0 personas`);
    });
  });

  describe('one line per class', () => {
    it('writes the class, when and where, its teacher and its count, with the names closed', async () => {
      renderPage(answer([row('Luis Soto'), row('Ana Perez')]));
      await screen.findByText('Ana Perez');
      await userEvent.click(groupSummary('lunes, 26 de octubre'));

      const line = screen.getByText(LINE).closest('summary');
      expect(line).toHaveTextContent(OCCURRENCE.genreName);
      expect(line).toHaveTextContent(SESSION.teacher.name);
      expect(line).toHaveTextContent('2 personas');
      expect(screen.getByText('Ana Perez')).not.toBeVisible();

      await userEvent.click(screen.getByText(LINE));

      const names = screen.getByRole('list', { name: OCCURRENCE.genreName });
      expect(within(names).getAllByRole('listitem').map((item) => item.textContent))
        .toEqual(['Ana Perez', 'Luis Soto']);
      expect(screen.getByText('Ana Perez')).toBeVisible();
    });

    it('shows a class nobody confirmed as one line with no names to open', async () => {
      renderPage(answer([row('Ana Perez')]));
      await screen.findByText('Ana Perez');
      await userEvent.click(groupSummary('lunes, 26 de octubre'));

      const empty = screen.getByText('26 de octubre de 2026 · 20:30 a 22:00 · Sala 1')
        .closest('.attendee-list__class');
      expect(empty).toHaveTextContent('0 personas');
      expect(empty.querySelector('details')).toBeNull();
    });

    it('draws the occupancy as a bar against the fullest class, hidden from screen readers', async () => {
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      const bar = screen.getByText(LINE).closest('.attendee-list__class').querySelector('meter');
      expect(bar).toHaveAttribute('value', '2');
      expect(bar).toHaveAttribute('max', '2');
      expect(bar).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('counts the confirmations of the week, the fullest class and the classes with nobody', async () => {
    renderPage(answer(WEEK));
    await screen.findByText('Ana Perez');

    const counter = (term) => screen.getByText(term, { selector: 'dt' }).nextElementSibling;
    expect(counter('Confirmados de la semana')).toHaveTextContent('3');
    expect(counter('La clase más llena'))
      .toHaveTextContent(`${OCCURRENCE.genreName} · lunes, 26 de octubre, 18:00 · 2 personas`);
    expect(counter('Clases sin nadie')).toHaveTextContent(String(SCHEDULED.length - 2));
  });

  describe('search', () => {
    const search = (text) => userEvent.type(screen.getByRole('searchbox', { name: 'Buscar miembro o clase' }), text);

    it('finds a member across the groups, showing only where they are, opened', async () => {
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      await search('carla diaz');

      expect(groupTitles()).toEqual(['jueves, 22 de octubre · 1 clase · 1 persona']);
      expect(screen.getByText('Carla Díaz')).toBeVisible();
      expect(screen.queryByText('Ana Perez')).not.toBeInTheDocument();
    });

    it('finds a class by its name, in whatever grouping', async () => {
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');
      await userEvent.click(screen.getByRole('radio', { name: 'Profesor' }));

      await search(OTHER.genreName.toUpperCase());

      const classes = [...document.querySelectorAll('.attendee-list__genre')].map((genre) => genre.textContent);
      expect(classes.length).toBeGreaterThan(0);
      expect(new Set(classes)).toEqual(new Set([OTHER.genreName]));
      expect(screen.getByText('Carla Díaz')).toBeVisible();
    });

    it('says so when nothing matches, and the counters stay those of the week', async () => {
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      await search('zzz');

      expect(screen.getByText('Ninguna clase ni miembro coincide con tu búsqueda.')).toBeInTheDocument();
      expect(groupTitles()).toEqual([]);
      expect(screen.getByText('Confirmados de la semana', { selector: 'dt' }).nextElementSibling)
        .toHaveTextContent('3');
    });
  });

  describe('remembering the grouping', () => {
    it('opens with the last grouping chosen', async () => {
      const first = renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');
      await userEvent.click(screen.getByRole('radio', { name: 'Género' }));
      first.unmount();

      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      expect(screen.getByRole('radio', { name: 'Género' })).toBeChecked();
    });

    it('works by day, and still lets the grouping change, when the storage throws', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      expect(screen.getByRole('radio', { name: 'Día' })).toBeChecked();
      await userEvent.click(screen.getByRole('radio', { name: 'Profesor' }));
      expect(screen.getByRole('radio', { name: 'Profesor' })).toBeChecked();
    });

    it('ignores a stored value that is no grouping', async () => {
      window.localStorage.setItem('admin-attendance-group-by', 'room');
      renderPage(answer(WEEK));
      await screen.findByText('Ana Perez');

      expect(screen.getByRole('radio', { name: 'Día' })).toBeChecked();
    });
  });

  it('shows no class when nobody confirmed, and says so', async () => {
    renderPage(answer([]));

    expect(await screen.findByText('Nadie ha confirmado todavía.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Agrupar por' })).not.toBeInTheDocument();
    expect(screen.queryByText('Confirmados de la semana')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('puts a confirmation that left the schedule under the fixed title, apart from the classes', async () => {
    renderPage(answer([row('Ana Perez'), offSchedule('Beto Ruiz')]));

    const mismatch = await screen.findByRole('region', { name: 'Ya no coincide con el horario' });
    expect(within(mismatch).getByText('Beto Ruiz')).toBeInTheDocument();
    expect(within(mismatch).getByText('23 de octubre de 2026 · 23:30 a 00:30 · Sala 1'))
      .toBeInTheDocument();
    expect(within(mismatch).queryByText('Ana Perez')).not.toBeInTheDocument();
    const names = screen.getByRole('list', { name: OCCURRENCE.genreName });
    expect(within(names).queryByText('Beto Ruiz')).not.toBeInTheDocument();
    expect(screen.getByText('Confirmados de la semana', { selector: 'dt' }).nextElementSibling)
      .toHaveTextContent('1');
  });

  it('shows the mismatch section even when every confirmation left the schedule', async () => {
    renderPage(answer([offSchedule('Beto Ruiz')]));

    expect(await screen.findByRole('region', { name: 'Ya no coincide con el horario' }))
      .toBeInTheDocument();
    expect(screen.queryByText('Nadie ha confirmado todavía.')).not.toBeInTheDocument();
    expect(screen.getByText('La clase más llena', { selector: 'dt' }).nextElementSibling)
      .toHaveTextContent('Ninguna todavía');
  });

  it('shows nothing of a member but the name', async () => {
    renderPage(answer([{ ...row('Ana Perez'), email: 'ana@example.test', status: 'active' }]));

    await screen.findByText('Ana Perez');
    expect(screen.queryByText(/ana@example\.test|active|id-Ana/)).not.toBeInTheDocument();
  });

  describe('when the read fails', () => {
    const failing = () => vi.fn(async () => ({ ok: false, code: 'NETWORK' }));

    it('shows a fixed alert, with nothing of the code, and a way to try again', async () => {
      renderPage(failing());

      expect(await screen.findByRole('alert'))
        .toHaveTextContent('No pudimos cargar las confirmaciones de asistencia.');
      expect(screen.queryByText(/NETWORK/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
      expect(screen.queryByText('Nadie ha confirmado todavía.')).not.toBeInTheDocument();
    });

    it('reads again on retry and then shows the list', async () => {
      const list = vi.fn()
        .mockResolvedValueOnce({ ok: false, code: 'UNKNOWN' })
        .mockResolvedValueOnce({ ok: true, data: [row('Ana Perez')] });
      renderPage(list);
      fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('Ana Perez')).toBeInTheDocument();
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
  // The page must still show who confirmed, and say it could not compare.
  describe('when the confirmations cannot be compared with the schedule (P3)', () => {
    it.each([
      ['a start time with seconds', { startTime: '19:00:30' }],
      ['a date that is no calendar day', { classDate: '2026-02-30' }],
    ])('shows an alert and the best-effort list, with no mismatch section, for %s', async (_label, bad) => {
      renderPage(answer([row('Ana Perez'), row('Beto Ruiz', bad)]));

      expect(await screen.findByRole('alert'))
        .toHaveTextContent('No pudimos comparar las confirmaciones con el horario actual.');
      expect(screen.getByText('Ana Perez')).toBeInTheDocument();
      expect(screen.getByText('Beto Ruiz')).toBeInTheDocument();
      expect(screen.queryByText('Ya no coincide con el horario')).not.toBeInTheDocument();
      expect(screen.queryByText('Nadie ha confirmado todavía.')).not.toBeInTheDocument();
    });

    it('groups the best-effort list by class, lists no class of the schedule and counts no empty one', async () => {
      renderPage(answer([
        row('Ana Perez'),
        row('Beto Ruiz', { startTime: '19:00:30' }),
        row('Carla Soto'),
      ]));

      await screen.findByRole('alert');
      expect(document.querySelectorAll('.attendee-list__class')).toHaveLength(2);
      expect(screen.getByText('2 personas', { selector: '.attendee-list__count' })).toBeInTheDocument();
      expect(screen.getByText('1 persona', { selector: '.attendee-list__count' })).toBeInTheDocument();
      expect(screen.queryByText('Clases sin nadie')).not.toBeInTheDocument();
    });

    it('does not echo the bad value', async () => {
      renderPage(answer([row('Beto Ruiz', { classDate: 'internal-detail-7' })]));

      await screen.findByRole('alert');
      expect(screen.queryByText(/internal-detail-7/)).not.toBeInTheDocument();
    });

    it('does not raise the alert for a list that compares fine', async () => {
      renderPage(answer([row('Ana Perez')]));

      await screen.findByText('Ana Perez');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('renders nothing, asking for nothing, without an attendance adapter', () => {
    const { container } = renderPage(vi.fn(), { attendance: null });

    expect(container).toBeEmptyDOMElement();
  });
});
