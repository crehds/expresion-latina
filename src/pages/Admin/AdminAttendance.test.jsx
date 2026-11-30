import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

import academy from '../../data/academy.json';
import { getSessionsForWeekday } from '../../data/selectors';
import { ContentTestProvider } from '../../features/catalog/composition/contentTestUtils';
import { occurrenceKey, occurrenceOn } from '../../features/attendance/domain/occurrences';
import BackendContext from '../../shared/backend/BackendContext';
import { addDays, limaInstant, weekdayOf } from '../../shared/limaCalendar';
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

// The classes of a day of the schedule, in time order, each with its teacher's name.
const classesOn = (date) => getSessionsForWeekday(weekdayOf(date))
  .map((session) => ({
    ...occurrenceOn(session, date), teacherName: session.teacher?.name ?? null,
  }))
  .sort((a, b) => a.startTime.localeCompare(b.startTime));
const MONDAY_CLASSES = classesOn(MONDAY);
// The last class of that Monday, which nobody of WEEK confirmed.
const LATE = MONDAY_CLASSES[2];

const LINE = '26 de octubre de 2026 · 18:00 a 19:00 · Sala 1';
const PAGE = '/admin/attendance';
// The section of the confirmations whose class left the schedule (S14).
const CHANGED = 'Clases que cambiaron: a quién avisar';
const ON_MONDAY = `${PAGE}?view=focus&by=day&value=${MONDAY}`;
// The same address, with one class of it chosen.
const choosing = (url, occurrence) => `${url}&class=${encodeURIComponent(occurrenceKey(occurrence))}`;
// How the list of the focused view writes a class: its date (by genre or teacher),
// its time, its genre, its teacher and its count.
const lineOf = (occurrence, count, date = '') => [
  date, `${occurrence.startTime} a ${occurrence.endTime}`, occurrence.genreName,
  occurrence.teacherName, count,
].filter(Boolean).join(' ');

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
  { attendance = { listUpcomingConfirmations }, url = PAGE, source } = {},
) {
  const router = createMemoryRouter(
    [{ path: PAGE, element: <AdminAttendance /> }],
    { initialEntries: [url] },
  );
  const view = render(
    <BackendContext.Provider value={{ enabled: true, services: { attendance } }}>
      <ContentTestProvider source={source}>
        <RouterProvider router={router} />
      </ContentTestProvider>
    </BackendContext.Provider>,
  );
  return { ...view, router };
}

const answer = (data) => vi.fn(async () => ({ ok: true, data }));

// The page once the week is read: its counters are always there.
const loaded = () => screen.findByText('Confirmados de la semana', { selector: 'dt' });
const counter = (term) => screen.getByText(term, { selector: 'dt' }).nextElementSibling;

// The overview: one tile per group, a link with its title and its numbers.
const tiles = (list = 'Días') => within(screen.getByRole('list', { name: list }))
  .getAllByRole('link').map((link) => link.textContent);
// The focused view: the strip names the focused group as the current page.
const focused = (bar = 'Días') => within(screen.getByRole('navigation', { name: bar }))
  .getByRole('link', { current: 'page' }).textContent;
// The focused view: a list of its classes, a link each, and the chosen class beside it.
const classList = () => screen.getByRole('list', { name: 'Clases' });
const classLinks = () => within(classList()).getAllByRole('link');
const classLines = () => classLinks().map((link) => link.textContent);
const chosenLine = () => within(classList()).getByRole('link', { current: true }).textContent;
const detail = () => document.querySelector('.attendee-list__detail');
const namesOf = (genreName) => within(screen.getByRole('list', { name: genreName }))
  .getAllByRole('listitem').map((item) => item.textContent);
const search = (text) => userEvent.type(screen.getByRole('searchbox', { name: 'Buscar miembro o clase' }), text);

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
    await loaded();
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

  describe('the focused view', () => {
    it('opens on today, every class of the day with its count, and no grouping to choose', async () => {
      renderPage(answer(WEEK));
      await loaded();

      expect(focused()).toBe('miércoles, 21 de octubre');
      expect(screen.getByRole('heading', { level: 3, name: 'miércoles, 21 de octubre' })).toBeInTheDocument();
      const today = getSessionsForWeekday(3);
      expect(classLines()).toHaveLength(today.length);
      expect(within(detail()).getByText(/^21 de octubre de 2026 · /)).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: 'Agrupar por' })).not.toBeInTheDocument();
    });

    it('opens on the next day with classes when today has none', async () => {
      // Sunday the 25th: the academy has no class on Sundays.
      vi.setSystemTime(new Date('2026-10-25T17:00:00Z'));
      renderPage(answer(WEEK));
      await loaded();

      expect(focused()).toBe('lunes, 26 de octubre');
    });

    it('switches to another day from the strip, its attendees shown directly, sorted', async () => {
      renderPage(answer(WEEK));
      await loaded();

      await userEvent.click(screen.getByRole('link', { name: 'lunes, 26 de octubre' }));

      expect(focused()).toBe('lunes, 26 de octubre');
      expect(namesOf(OCCURRENCE.genreName)).toEqual(['Ana Perez', 'Luis Soto']);
      expect(screen.getByText('Ana Perez')).toBeVisible();
      expect(document.querySelector('.attendee-list details')).toBeNull();
    });

    it('steps to the next and the previous day, with no previous on the first', async () => {
      renderPage(answer(WEEK));
      await loaded();
      expect(screen.queryByRole('link', { name: 'Día anterior' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('link', { name: 'Día siguiente' }));
      expect(focused()).toBe('jueves, 22 de octubre');
      await userEvent.click(screen.getByRole('link', { name: 'Día anterior' }));
      expect(focused()).toBe('miércoles, 21 de octubre');
    });

    it('writes each class, when and where, its teacher and its count', async () => {
      renderPage(answer([row('Luis Soto'), row('Ana Perez')]), { url: ON_MONDAY });
      await loaded();

      const chosen = screen.getByRole('region', { name: OCCURRENCE.genreName });
      expect(chosen).toBe(detail());
      expect(within(chosen).getByRole('heading', { name: OCCURRENCE.genreName })).toBeInTheDocument();
      expect(within(chosen).getByText(LINE)).toBeInTheDocument();
      expect(chosen).toHaveTextContent(SESSION.teacher.name);
      expect(within(chosen).getByText('2 personas', { selector: '.attendee-list__count' })).toBeInTheDocument();
    });

    it('shows a class nobody confirmed with no names under it', async () => {
      renderPage(answer([row('Ana Perez')]), { url: choosing(ON_MONDAY, LATE) });
      await loaded();

      const empty = screen.getByText('26 de octubre de 2026 · 20:30 a 22:00 · Sala 1')
        .closest('.attendee-list__detail');
      expect(empty).toHaveTextContent('0 personas');
      expect(empty.querySelector('ul')).toBeNull();
    });

    it('draws the occupancy as a bar against the fullest class of the week, hidden from screen readers', async () => {
      renderPage(answer(WEEK), { url: choosing(`${PAGE}?view=focus&by=day&value=${THURSDAY}`, OTHER) });
      await loaded();

      const bar = screen.getByText('Carla Díaz').closest('.attendee-list__detail').querySelector('meter');
      expect(bar).toHaveAttribute('value', '1');
      expect(bar).toHaveAttribute('max', '2');
      expect(bar).toHaveAttribute('aria-hidden', 'true');
    });

    it('focuses a genre from the address, with its classes of the whole week', async () => {
      renderPage(answer(WEEK), {
        url: choosing(`${PAGE}?view=focus&by=genre&value=${encodeURIComponent(SESSION.genre.name)}`, OCCURRENCE),
      });
      await loaded();

      expect(focused('Géneros')).toBe(SESSION.genre.name);
      const sameGenre = SCHEDULED.filter((session) => session.genre.id === SESSION.genre.id);
      expect(classLines()).toHaveLength(sameGenre.length);
      expect(namesOf(OCCURRENCE.genreName)).toEqual(['Ana Perez', 'Luis Soto']);
      expect(screen.queryByRole('link', { name: 'Día siguiente' })).not.toBeInTheDocument();
    });

    it('shows the overview for a value the address names that is no group', async () => {
      renderPage(answer(WEEK), { url: `${PAGE}?view=focus&by=day&value=2030-01-01` });
      await loaded();

      expect(tiles()).toHaveLength(6);
    });
  });

  describe('one class at a time in the focused view (S12)', () => {
    // Two people in the first Monday class and one in the last.
    const MONDAY_WEEK = [...WEEK, row('Diego Ríos', {}, LATE)];

    it('lists the classes one line each, in time order, and shows only the chosen one beside them', async () => {
      renderPage(answer(MONDAY_WEEK), { url: ON_MONDAY });
      await loaded();

      expect(classLines()).toEqual([
        lineOf(MONDAY_CLASSES[0], '2 personas'),
        lineOf(MONDAY_CLASSES[1], '0 personas'),
        lineOf(MONDAY_CLASSES[2], '1 persona'),
      ]);
      expect(chosenLine()).toBe(classLines()[0]);
      expect(document.querySelectorAll('.attendee-list__detail')).toHaveLength(1);
      expect(namesOf(OCCURRENCE.genreName)).toEqual(['Ana Perez', 'Luis Soto']);
      expect(screen.queryByText('Diego Ríos')).not.toBeInTheDocument();
      // The list comes first, so a narrow screen stacks the chosen class under it.
      const parts = [...document.querySelectorAll('.attendee-list > *')];
      expect(parts).toEqual([classList(), detail()]);
    });

    it('chooses a class from its line, into the address, and the back button chooses the one before', async () => {
      const { router } = renderPage(answer(MONDAY_WEEK), { url: ON_MONDAY });
      await loaded();

      await userEvent.click(screen.getByRole('link', { name: lineOf(LATE, '1 persona') }));

      expect(chosenLine()).toBe(lineOf(LATE, '1 persona'));
      expect(namesOf(LATE.genreName)).toEqual(['Diego Ríos']);
      expect(new URLSearchParams(router.state.location.search).get('class')).toBe(occurrenceKey(LATE));
      await act(() => router.navigate(-1));
      expect(chosenLine()).toBe(lineOf(MONDAY_CLASSES[0], '2 personas'));
    });

    it('restores the chosen class from the address', async () => {
      renderPage(answer(MONDAY_WEEK), { url: choosing(ON_MONDAY, LATE) });
      await loaded();

      expect(chosenLine()).toBe(lineOf(LATE, '1 persona'));
    });

    it('chooses as if none were named for a class the address names that is not in the view', async () => {
      renderPage(answer(MONDAY_WEEK), { url: `${ON_MONDAY}&class=${encodeURIComponent('2026-10-26|23:59|tango|sala-9')}` });
      await loaded();

      expect(chosenLine()).toBe(lineOf(MONDAY_CLASSES[0], '2 personas'));
    });

    describe('the class it opens on', () => {
      const at = (date, time) => vi.setSystemTime(limaInstant(date, time));
      const FRIDAY = '2026-10-23';

      it('is the class in progress today', async () => {
        at('2026-10-21', '19:30');
        renderPage(answer(WEEK));
        await loaded();

        expect(chosenLine()).toBe(lineOf(classesOn('2026-10-21')[1], '0 personas'));
      });

      it('is the next one today, between two classes', async () => {
        at(FRIDAY, '12:00');
        renderPage(answer([row('Ana Perez')]));
        await loaded();

        expect(focused()).toBe('viernes, 23 de octubre');
        expect(chosenLine()).toBe(lineOf(classesOn(FRIDAY)[1], '0 personas'));
      });

      it('is the first, once the classes of today are over', async () => {
        at(FRIDAY, '23:00');
        renderPage(answer([row('Ana Perez')]));
        await loaded();

        expect(chosenLine()).toBe(lineOf(classesOn(FRIDAY)[0], '0 personas'));
      });

      it('is the first in time order by genre, even with a class of it in progress', async () => {
        at(THURSDAY, '21:30');
        const [early, late] = classesOn(THURSDAY).filter((item) => item.genreId === 'salsa');
        const url = `${PAGE}?view=focus&by=genre&value=${encodeURIComponent(early.genreName)}`;
        const view = renderPage(answer(WEEK), { url });
        await loaded();

        expect(chosenLine()).toBe(lineOf(early, '0 personas', 'jueves, 22 de octubre'));
        view.unmount();

        renderPage(answer(WEEK), { url: `${PAGE}?view=focus&by=day&value=${THURSDAY}` });
        await loaded();
        expect(chosenLine()).toBe(lineOf(late, '0 personas'));
      });
    });

    it('writes the date on each line by teacher', async () => {
      const url = `${PAGE}?view=focus&by=teacher&value=${encodeURIComponent(SESSION.teacher.name)}`;
      renderPage(answer(MONDAY_WEEK), { url });
      await loaded();

      expect(focused('Profesores')).toBe(SESSION.teacher.name);
      expect(classLines().every((line) => /^\S+, \d+ de octubre \d\d:\d\d a /.test(line))).toBe(true);
      expect(classLines()).toContain(lineOf(MONDAY_CLASSES[0], '2 personas', 'lunes, 26 de octubre'));
    });

    it('keeps the list to the classes that match a search, and chooses the first left when the chosen one goes', async () => {
      renderPage(answer(MONDAY_WEEK), { url: choosing(ON_MONDAY, LATE) });
      await loaded();

      await search('luis');

      expect(classLines()).toEqual([lineOf(MONDAY_CLASSES[0], '2 personas')]);
      expect(chosenLine()).toBe(lineOf(MONDAY_CLASSES[0], '2 personas'));
      expect(namesOf(OCCURRENCE.genreName)).toEqual(['Luis Soto']);
    });

    it('keeps the chosen class while a search still matches it', async () => {
      renderPage(answer(MONDAY_WEEK), { url: choosing(ON_MONDAY, LATE) });
      await loaded();

      // "o" is in Luis Soto, of the first class, and in Diego Ríos, of the chosen one.
      await search('o');

      expect(classLines()[0]).toBe(lineOf(MONDAY_CLASSES[0], '2 personas'));
      expect(chosenLine()).toBe(lineOf(LATE, '1 persona'));
    });
  });

  describe('the overview', () => {
    const toOverview = async () => {
      await loaded();
      await userEvent.click(screen.getByRole('link', { name: 'Semana' }));
    };

    it('is one compact tile per day with its numbers, back from the focused view', async () => {
      renderPage(answer(WEEK));
      await toOverview();

      expect(screen.getByRole('radio', { name: 'Día' })).toBeChecked();
      // Six days of the window hold classes; Saturday and Sunday hold none.
      expect(tiles()).toEqual([
        'miércoles, 21 de octubre 3 clases · 0 personas',
        'jueves, 22 de octubre 3 clases · 1 persona',
        'viernes, 23 de octubre 3 clases · 0 personas',
        'lunes, 26 de octubre 3 clases · 2 personas',
        'martes, 27 de octubre 3 clases · 0 personas',
        'miércoles, 28 de octubre 3 clases · 0 personas',
      ]);
      expect(screen.queryByText('Ana Perez')).not.toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Días' })).not.toBeInTheDocument();
    });

    it('opens the focused view of a day from its tile', async () => {
      renderPage(answer(WEEK));
      await toOverview();

      await userEvent.click(screen.getByRole('link', { name: /^lunes, 26 de octubre/ }));

      expect(focused()).toBe('lunes, 26 de octubre');
      expect(screen.getByText('Ana Perez')).toBeVisible();
    });

    it('groups the same classes by genre', async () => {
      renderPage(answer(WEEK));
      await toOverview();

      await userEvent.click(screen.getByRole('radio', { name: 'Género' }));

      const genres = new Set(SCHEDULED.map((session) => session.genre.name));
      expect(tiles('Géneros')).toHaveLength(genres.size);
      const sameGenre = SCHEDULED.filter((session) => session.genre.id === SESSION.genre.id).length;
      expect(tiles('Géneros')).toContain(`${SESSION.genre.name} ${sameGenre} clases · 2 personas`);
    });

    it('groups the same classes by teacher, and gathers the classes without one', async () => {
      renderPage(answer(WEEK), { url: `${PAGE}?view=overview&by=teacher` });
      await loaded();

      expect(screen.getByRole('radio', { name: 'Profesor' })).toBeChecked();
      const sameTeacher = SCHEDULED.filter((session) => session.teacher?.id === SESSION.teacher.id);
      expect(tiles('Profesores'))
        .toContain(`${SESSION.teacher.name} ${sameTeacher.length} clases · 2 personas`);
      const withNobody = SCHEDULED.filter((session) => !session.teacher).length;
      expect(tiles('Profesores')).toContain(`Sin profesor asignado ${withNobody} clases · 0 personas`);
    });
  });

  describe('the address', () => {
    it('lets the back button undo each step', async () => {
      const { router } = renderPage(answer(WEEK));
      await loaded();
      await userEvent.click(screen.getByRole('link', { name: 'Semana' }));
      await userEvent.click(screen.getByRole('radio', { name: 'Género' }));
      await userEvent.click(screen.getByRole('link', { name: new RegExp(`^${OTHER.genreName} `) }));
      expect(focused('Géneros')).toBe(OTHER.genreName);

      await act(() => router.navigate(-1));
      expect(tiles('Géneros').length).toBeGreaterThan(1);
      await act(() => router.navigate(-1));
      expect(tiles('Días')).toHaveLength(6);
      await act(() => router.navigate(-1));
      expect(focused()).toBe('miércoles, 21 de octubre');
    });

    it('writes the view, the grouping and the value into the address', async () => {
      const { router } = renderPage(answer(WEEK));
      await loaded();
      await userEvent.click(screen.getByRole('link', { name: 'lunes, 26 de octubre' }));

      expect(router.state.location.search).toBe(`?view=focus&by=day&value=${MONDAY}`);
    });
  });

  it('counts the confirmations of the week, the fullest class and the classes with nobody', async () => {
    renderPage(answer(WEEK));
    await loaded();

    expect(counter('Confirmados de la semana')).toHaveTextContent('3');
    expect(counter('La clase más llena'))
      .toHaveTextContent(`${OCCURRENCE.genreName} · lunes, 26 de octubre, 18:00 · 2 personas`);
    expect(counter('Clases sin nadie')).toHaveTextContent(String(SCHEDULED.length - 2));
  });

  describe('search', () => {
    it('keeps only the tiles with matches in the overview, and says how many classes match', async () => {
      renderPage(answer(WEEK), { url: `${PAGE}?view=overview&by=day` });
      await loaded();

      await search('carla diaz');

      expect(tiles()).toEqual(['jueves, 22 de octubre 1 clase · 1 persona']);
      expect(screen.getByRole('status')).toHaveTextContent('1 clase coincide con tu búsqueda.');
    });

    it('finds a class by its name, in whatever grouping', async () => {
      renderPage(answer(WEEK), { url: `${PAGE}?view=overview&by=teacher` });
      await loaded();

      await search(OTHER.genreName.toUpperCase());

      const sameGenre = SCHEDULED.filter((session) => session.genre.id === OTHER_SESSION.genre.id);
      expect(screen.getByRole('status'))
        .toHaveTextContent(`${sameGenre.length} clases coinciden con tu búsqueda.`);
    });

    it('filters the classes and the names of the focused day', async () => {
      renderPage(answer(WEEK), { url: ON_MONDAY });
      await loaded();

      await search('luis');

      expect(classLines()).toEqual([lineOf(MONDAY_CLASSES[0], '2 personas')]);
      expect(namesOf(OCCURRENCE.genreName)).toEqual(['Luis Soto']);
    });

    it('keeps every name of a class found by its name', async () => {
      renderPage(answer(WEEK), { url: ON_MONDAY });
      await loaded();

      await search(OCCURRENCE.genreName);

      expect(namesOf(OCCURRENCE.genreName)).toEqual(['Ana Perez', 'Luis Soto']);
    });

    it.each([
      ['the overview', `${PAGE}?view=overview&by=day`],
      ['the focused view', ON_MONDAY],
    ])('says so when nothing matches in %s, and the counters stay those of the week', async (_label, url) => {
      renderPage(answer(WEEK), { url });
      await loaded();

      await search('zzz');

      expect(screen.getByText('Ninguna clase ni miembro coincide con tu búsqueda.')).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Días' })).not.toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Clases' })).not.toBeInTheDocument();
      expect(detail()).toBeNull();
      expect(counter('Confirmados de la semana')).toHaveTextContent('3');
    });
  });

  describe('remembering the grouping', () => {
    it('lands on today by day whatever grouping is remembered, which the overview then takes', async () => {
      const first = renderPage(answer(WEEK), { url: `${PAGE}?view=overview&by=day` });
      await loaded();
      await userEvent.click(screen.getByRole('radio', { name: 'Género' }));
      first.unmount();

      const { router } = renderPage(answer(WEEK));
      await loaded();

      expect(focused()).toBe('miércoles, 21 de octubre');
      await userEvent.click(screen.getByRole('link', { name: 'Semana' }));
      expect(router.state.location.search).toBe('?view=overview');
      expect(screen.getByRole('radio', { name: 'Género' })).toBeChecked();
      expect(tiles('Géneros').length).toBeGreaterThan(1);
    });

    it('lets the address win over the remembered grouping', async () => {
      window.localStorage.setItem('admin-attendance-group-by', 'genre');
      renderPage(answer(WEEK), { url: `${PAGE}?view=overview&by=teacher` });
      await loaded();

      expect(screen.getByRole('radio', { name: 'Profesor' })).toBeChecked();
    });

    it('works on today, and still lets the grouping change, when the storage throws', async () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
      renderPage(answer(WEEK));
      await loaded();

      expect(focused()).toBe('miércoles, 21 de octubre');
      await userEvent.click(screen.getByRole('link', { name: 'Semana' }));
      await userEvent.click(screen.getByRole('radio', { name: 'Profesor' }));
      expect(screen.getByRole('radio', { name: 'Profesor' })).toBeChecked();
    });

    it('ignores a stored value that is no grouping', async () => {
      window.localStorage.setItem('admin-attendance-group-by', 'room');
      renderPage(answer(WEEK));
      await loaded();

      expect(focused()).toBe('miércoles, 21 de octubre');
    });
  });

  it('shows no class when nobody confirmed, and says so', async () => {
    renderPage(answer([]));

    expect(await screen.findByText('Nadie ha confirmado todavía.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Agrupar por' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Días' })).not.toBeInTheDocument();
    expect(screen.queryByText('Confirmados de la semana')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('groups by class the confirmations that left the schedule, each name a link to the member page', async () => {
    renderPage(answer([
      row('Ana Perez'),
      offSchedule('Beto Ruiz', { email: 'beto@example.test', phone: '+51 999 888 777' }),
      offSchedule('Carla Soto'),
      offSchedule('Dani Paz', { classDate: '2026-10-22' }),
    ]), { url: ON_MONDAY });

    const section = await screen.findByRole('region', { name: CHANGED });
    expect(within(section).getAllByText(/^Ya no está en el horario · /).map((line) => line.textContent))
      .toEqual(['Ya no está en el horario · 1 persona', 'Ya no está en el horario · 2 personas']);
    expect(within(section).getByText('22 de octubre de 2026 · 23:30 a 00:30 · Sala 1')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Beto Ruiz' }))
      .toHaveAttribute('href', '/admin/members/id-Beto%20Ruiz');
    expect(within(section).getByRole('button', { name: /^Copiar nombres de .*, viernes, 23 de octubre, 23:30$/ }))
      .toBeInTheDocument();
    expect(section.innerHTML).not.toMatch(/beto@example\.test|999 888 777|mailto:|tel:/);
    expect(counter('Confirmados de la semana')).toHaveTextContent('1');
  });

  it('puts a confirmation that left the schedule under the fixed title, apart from the classes', async () => {
    renderPage(answer([row('Ana Perez'), offSchedule('Beto Ruiz')]), { url: ON_MONDAY });

    const mismatch = await screen.findByRole('region', { name: CHANGED });
    expect(within(mismatch).getByText('Beto Ruiz')).toBeInTheDocument();
    expect(within(mismatch).getByText('23 de octubre de 2026 · 23:30 a 00:30 · Sala 1'))
      .toBeInTheDocument();
    expect(within(mismatch).queryByText('Ana Perez')).not.toBeInTheDocument();
    expect(namesOf(OCCURRENCE.genreName)).toEqual(['Ana Perez']);
    expect(counter('Confirmados de la semana')).toHaveTextContent('1');
  });

  describe('a class of a cycle that starts later this week (S13)', () => {
    // Wednesday 2026-10-28 is the last day of the window; today, Wednesday the 21st, has no class.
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
      await loaded();

      const mismatch = screen.getByRole('region', { name: CHANGED });
      expect(within(mismatch).getByText('Beto Ruiz')).toBeInTheDocument();
      expect(within(mismatch).queryByText('Ana Perez')).not.toBeInTheDocument();
    });
  });

  it('shows the mismatch section in the overview as well', async () => {
    renderPage(answer([row('Ana Perez'), offSchedule('Beto Ruiz')]), { url: `${PAGE}?view=overview` });
    await loaded();

    expect(screen.getByRole('region', { name: CHANGED })).toBeInTheDocument();
  });

  it('shows the mismatch section even when every confirmation left the schedule', async () => {
    renderPage(answer([offSchedule('Beto Ruiz')]));

    expect(await screen.findByRole('region', { name: CHANGED }))
      .toBeInTheDocument();
    expect(screen.queryByText('Nadie ha confirmado todavía.')).not.toBeInTheDocument();
    expect(counter('La clase más llena')).toHaveTextContent('Ninguna todavía');
  });

  it('shows nothing of a member but the name', async () => {
    renderPage(answer([{ ...row('Ana Perez'), email: 'ana@example.test', status: 'active' }]), { url: ON_MONDAY });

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
      renderPage(list, { url: ON_MONDAY });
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
    const byGenre = `${PAGE}?view=focus&by=genre&value=${encodeURIComponent(OCCURRENCE.genreName)}`;

    it.each([
      ['a start time with seconds', { startTime: '19:00:30' }],
      ['a date that is no calendar day', { classDate: '2026-02-30' }],
    ])('shows an alert and the best-effort list, with no mismatch section, for %s', async (_label, bad) => {
      renderPage(answer([row('Ana Perez'), row('Beto Ruiz', bad)]), { url: byGenre });

      expect(await screen.findByRole('alert'))
        .toHaveTextContent('No pudimos comparar las confirmaciones con el horario actual.');
      expect(classLines()).toHaveLength(2);
      await userEvent.click(classLinks()[0]);
      const first = namesOf(OCCURRENCE.genreName);
      await userEvent.click(classLinks()[1]);
      expect([...first, ...namesOf(OCCURRENCE.genreName)].sort()).toEqual(['Ana Perez', 'Beto Ruiz']);
      expect(screen.queryByText(CHANGED)).not.toBeInTheDocument();
      expect(screen.queryByText('Nadie ha confirmado todavía.')).not.toBeInTheDocument();
    });

    it('groups the best-effort list by class, lists no class of the schedule and counts no empty one', async () => {
      renderPage(answer([
        row('Ana Perez'),
        row('Beto Ruiz', { startTime: '19:00:30' }),
        row('Carla Soto'),
      ]));

      await screen.findByRole('alert');
      expect(focused()).toBe('lunes, 26 de octubre');
      expect(classLines()).toHaveLength(2);
      expect(classLines()[0]).toMatch(/^18:00 a 19:00 .* 2 personas$/);
      expect(classLines()[1]).toMatch(/^19:00:30 a 19:00 .* 1 persona$/);
      expect(screen.queryByText('Clases sin nadie')).not.toBeInTheDocument();
    });

    it('does not echo the bad value', async () => {
      renderPage(answer([row('Beto Ruiz', { classDate: 'internal-detail-7' })]));

      await screen.findByRole('alert');
      expect(focused()).toBe('Fecha no disponible');
      expect(screen.queryByText(/internal-detail-7/)).not.toBeInTheDocument();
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

    expect(container).toBeEmptyDOMElement();
  });
});
