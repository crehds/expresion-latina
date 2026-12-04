import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PropTypes from 'prop-types';
import { MemoryRouter } from 'react-router-dom';

import academy from '../../data/academy.json';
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

  it('leaves out a class outside the week shown', () => {
    renderWith([{ ...OFFER, date: '2025-10-25' }]);

    expect(screen.queryByText('Taller de giros')).not.toBeInTheDocument();
  });

  it('shows the same schedule as before when there is no single class', () => {
    renderWith([]);

    expect(screen.queryByText('Clase suelta')).not.toBeInTheDocument();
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
