import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { MemoryRouter } from 'react-router-dom';

import academy from '../../data/__fixtures__/academy.json';
import { ContentContext, readyContent } from '../../features/catalog/composition/ContentProvider';
import Schedules from './Schedules';

// The academy's single class on the public schedule (odd/tasks/business-model-d5-single-classes
// S2):
// highlighted on its day, with its link, among the weekly classes.

function mockViewport(isWide) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: isWide,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
}

// A Tuesday, so the week runs Tuesday 7 to Monday 13 October 2025.
const TUESDAY = new Date('2025-10-07T12:00:00');
const [teacher] = academy.teachers;
const [genre] = academy.genres;

const OFFER = {
  id: 'k1',
  name: 'Taller de giros',
  genreId: genre.id,
  teacherId: teacher.id,
  date: '2025-10-11',
  start: '19:00',
  end: '21:00',
  price: 35,
  places: 20,
  placesLeft: 2,
};

const renderWith = (singleClasses, source = academy) => {
  const value = { ...readyContent(source), singleClasses };
  function Wrapper({ children }) {
    return (
      <MemoryRouter>
        <ContentContext.Provider value={value}>{children}</ContentContext.Provider>
      </MemoryRouter>
    );
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  return render(<Schedules />, { wrapper: Wrapper });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TUESDAY);
});

afterEach(() => vi.useRealTimers());

// Production started with no course at all (L29): a single class alone must still show.
describe('Schedules before the academy has any weekly class', () => {
  const noClasses = { ...academy, sessions: [] };
  const NOT_PUBLISHED = 'Todavía no publicamos el horario de esta semana.';

  beforeEach(() => mockViewport(true));

  it('shows a single class of this week on its day', () => {
    renderWith([OFFER], noClasses);

    expect(screen.queryByText(NOT_PUBLISHED)).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: /^Clase suelta: Taller de giros/ });
    expect(screen.getByRole('region', { name: 'Sábado' })).toContainElement(link);
  });

  it('says the schedule is not published when the week holds nothing', () => {
    renderWith([], noClasses);

    expect(screen.getByText(NOT_PUBLISHED)).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('Schedules with a single class, wide screen', () => {
  beforeEach(() => mockViewport(true));

  it('shows the class on its day with its tag, date, hours, teacher, genre, price and places', () => {
    renderWith([OFFER]);

    const link = screen.getByRole('link', {
      name: 'Clase suelta: Taller de giros, sábado 11 de octubre, 19:00 a 21:00. Quedan 2 lugares.',
    });
    expect(link).toHaveAttribute('href', '/single-classes/k1');
    expect(within(link).getByText('Clase suelta')).toBeInTheDocument();
    expect(within(link).getByText('Sáb 11 de octubre · 19:00 – 21:00')).toBeInTheDocument();
    expect(within(link).getByText('Taller de giros')).toBeInTheDocument();
    expect(within(link).getByText(`${teacher.name} · ${genre.name}`)).toBeInTheDocument();
    expect(within(link).getByText('S/ 35.00 · Quedan 2 lugares')).toBeInTheDocument();
    expect(within(link).getByText('Ver y inscribirme')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Sábado' })).toContainElement(link);
  });

  it('says "Clase llena" when no place is left, and still links', () => {
    renderWith([{ ...OFFER, placesLeft: 0 }]);

    expect(screen.getByText('S/ 35.00 · Clase llena')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Clase llena/ })).toBeInTheDocument();
  });

  it('leaves a class after the week out of the week', () => {
    renderWith([{ ...OFFER, date: '2025-10-25' }]);

    const link = screen.getByRole('link', { name: /^Clase suelta: Taller de giros/ });
    expect(screen.getByRole('region', { name: 'Próximas clases sueltas' })).toContainElement(link);
    expect(screen.getByRole('region', { name: 'Sábado' })).not.toContainElement(link);
  });

  it('shows the same schedule as before when there is no single class', () => {
    renderWith([]);

    expect(screen.queryByText('Clase suelta')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Próximas clases sueltas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Se viene/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
  });
});

describe('Schedules with a single class, narrow screen', () => {
  beforeEach(() => mockViewport(false));

  it('shows the class under the day it belongs to', async () => {
    const user = userEvent.setup();
    renderWith([OFFER]);

    expect(screen.queryByText('Taller de giros')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sábado' }));

    expect(screen.getByRole('link', { name: /Clase suelta: Taller de giros/ })).toBeInTheDocument();
  });

  it('puts the class among the day\'s others by start time', async () => {
    const user = userEvent.setup();
    renderWith([{ ...OFFER, start: '07:00', end: '08:00' }]);

    await user.click(screen.getByRole('button', { name: 'Sábado' }));

    const items = screen.getAllByRole('listitem').filter((item) => item.closest('.day-agenda'));
    expect(items[0]).toHaveTextContent('Taller de giros');
  });
});

// The single classes after the week shown (odd/tasks/upcoming-single-classes S1, S3, S4): listed
// below the week, and announced above it so nobody misses them for not scrolling.
describe('Schedules with single classes after the week', () => {
  const LATER = {
    ...OFFER, id: 'k2', name: 'Bachata: musicalidad', date: '2025-10-18', start: '16:00', end: '18:00', placesLeft: 8,
  };
  const LAST = {
    ...OFFER, id: 'k3', name: 'Salsa caleña desde cero', date: '2025-10-26', start: '10:00', end: '12:00', placesLeft: 12,
  };
  const names = (region) => within(region).getAllByRole('link').map((link) => within(link).getByText(/^(Taller|Bachata|Salsa)/).textContent);

  describe('wide screen', () => {
    beforeEach(() => mockViewport(true));

    it('lists them below the week, earliest first, each with its card', () => {
      renderWith([LAST, OFFER, LATER]);

      const section = screen.getByRole('region', { name: 'Próximas clases sueltas' });
      expect(within(section).getByText('Después de esta semana. Si alguna te interesa, inscríbete desde su tarjeta.')).toBeInTheDocument();
      expect(names(section)).toEqual(['Bachata: musicalidad', 'Salsa caleña desde cero']);
      const card = within(section).getByRole('link', {
        name: 'Clase suelta: Bachata: musicalidad, sábado 18 de octubre, 16:00 a 18:00. Quedan 8 lugares.',
      });
      expect(card).toHaveAttribute('href', '/single-classes/k2');
      expect(within(card).getByText('Sáb 18 de octubre · 16:00 – 18:00')).toBeInTheDocument();
    });

    it('announces them above the week with a link down to the list', () => {
      renderWith([LAST, OFFER, LATER]);

      const notice = screen.getByRole('link', { name: /^Se vienen 2 clases sueltas/ });
      expect(notice).toHaveAttribute('href', '#proximas-clases-sueltas');
      expect(notice).toHaveTextContent('Bachata: musicalidad (sáb 18 de octubre) y 1 más');
      expect(within(notice).getByText('Ver')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Próximas clases sueltas' })).toHaveAttribute('id', 'proximas-clases-sueltas');
      const week = screen.getByRole('region', { name: 'Lunes' });
      // eslint-disable-next-line no-bitwise
      expect(notice.compareDocumentPosition(week) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('names a lone one without "y más"', () => {
      renderWith([LATER]);

      const notice = screen.getByRole('link', { name: /^Se viene 1 clase suelta/ });
      expect(notice).toHaveTextContent('Bachata: musicalidad (sáb 18 de octubre)');
      expect(notice).not.toHaveTextContent('más');
    });

    it('keeps the last day of the week in the week and the next one in the list', () => {
      renderWith([{ ...OFFER, date: '2025-10-13' }, { ...LATER, date: '2025-10-14' }]);

      const section = screen.getByRole('region', { name: 'Próximas clases sueltas' });
      expect(names(section)).toEqual(['Bachata: musicalidad']);
      expect(screen.getByRole('region', { name: 'Lunes' })).toHaveTextContent('Taller de giros');
    });

    it('shows them under the empty week when the week holds nothing', () => {
      renderWith([LATER], { ...academy, sessions: [] });

      expect(screen.getByText('Todavía no publicamos el horario de esta semana.')).toBeInTheDocument();
      const section = screen.getByRole('region', { name: 'Próximas clases sueltas' });
      expect(names(section)).toEqual(['Bachata: musicalidad']);
    });
  });

  describe('narrow screen', () => {
    beforeEach(() => mockViewport(false));

    it('lists them below the day whichever day is chosen, and announces them above', async () => {
      const user = userEvent.setup();
      renderWith([LATER]);

      expect(screen.getByRole('link', { name: /^Se viene 1 clase suelta/ })).toHaveAttribute('href', '#proximas-clases-sueltas');
      expect(names(screen.getByRole('region', { name: 'Próximas clases sueltas' }))).toEqual(['Bachata: musicalidad']);
      await user.click(screen.getByRole('button', { name: 'Sábado' }));

      expect(names(screen.getByRole('region', { name: 'Próximas clases sueltas' }))).toEqual(['Bachata: musicalidad']);
    });
  });
});
