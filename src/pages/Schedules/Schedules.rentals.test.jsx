import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import academy from '../../data/__fixtures__/academy.json';
import { withContent } from '../../features/catalog/composition/contentTestUtils';
import Schedules from './Schedules';

// Rented spaces on the public schedule (odd/tasks/business-model-d2-rentals S9): their own cards,
// among the classes of their day, never sessions.

function mockViewport(isWide) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: isWide,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
}

// A Tuesday, so the week runs Tuesday 7 to Monday 13 October 2025.
const TUESDAY = new Date('2025-10-07T12:00:00');

const block = (overrides) => ({
  id: 'sala-1:2025-10-07:18:00',
  date: '2025-10-07',
  dayId: 'martes',
  start: '18:00',
  end: '19:00',
  room: 'Sala 1',
  title: null,
  ...overrides,
});

const WITHOUT_TEXT = block({});
const WITH_TEXT = block({
  id: 'sala-1:2025-10-07:20:30', start: '20:30', end: '21:00', title: 'Taller de salsa de Ana',
});

const renderWith = (rentalBlocks) => render(<Schedules />, {
  wrapper: withContent(MemoryRouter, { ...academy, rentalBlocks }),
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TUESDAY);
});

afterEach(() => vi.useRealTimers());

const cards = () => screen.getAllByRole('article');

describe('Schedules with rented spaces on a narrow screen', () => {
  beforeEach(() => mockViewport(false));

  it('puts each block in time order among the classes of its day', () => {
    renderWith([WITH_TEXT, WITHOUT_TEXT]);

    expect(cards().map((card) => card.querySelector('time').textContent))
      .toEqual(['18:00', '19:00', '20:00', '20:30', '21:00']);
  });

  it('calls a block with no agreed text "Espacio alquilado", with no mark under it', () => {
    renderWith([WITHOUT_TEXT]);

    const card = cards()[0];
    expect(within(card).getByRole('heading', { level: 3, name: 'Espacio alquilado' })).toBeInTheDocument();
    expect(card).toHaveTextContent('18:00 – 19:00');
    expect(within(card).queryByText('Profesor invitado')).not.toBeInTheDocument();
  });

  it('heads a block with its agreed text and marks it "Profesor invitado" under it', () => {
    renderWith([WITH_TEXT]);

    const card = cards()[2];
    const heading = within(card).getByRole('heading', { level: 3, name: 'Taller de salsa de Ana' });
    expect(within(card).getByText('Profesor invitado')).toBeInTheDocument();
    expect(heading.compareDocumentPosition(within(card).getByText('Profesor invitado')))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(card).queryByText('Espacio alquilado')).not.toBeInTheDocument();
  });

  it('gives a block no link, no button and nothing beyond its time and heading', () => {
    renderWith([WITHOUT_TEXT]);

    const card = cards()[0];
    expect(within(card).queryByRole('link')).not.toBeInTheDocument();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(card).not.toHaveTextContent('Sala 1');
  });

  it('shows only the blocks of the chosen day', async () => {
    const user = userEvent.setup();
    renderWith([WITHOUT_TEXT]);

    await user.click(screen.getByRole('button', { name: 'Miércoles' }));

    expect(screen.queryByText('Espacio alquilado')).not.toBeInTheDocument();
  });

  it('does not call a day with only rented spaces empty, and offers it', async () => {
    const user = userEvent.setup();
    renderWith([block({
      id: 'sala-1:2025-10-11:10:00', date: '2025-10-11', dayId: 'sabado', start: '10:00', end: '12:00',
    })]);

    await user.click(screen.getByRole('button', { name: 'Sábado' }));

    expect(screen.getByRole('heading', { level: 3, name: 'Espacio alquilado' })).toBeInTheDocument();
    expect(screen.queryByText('Sin clases este día.')).not.toBeInTheDocument();
  });

  it('ignores a block of a date outside the week shown', () => {
    renderWith([block({ date: '2025-10-14' })]);

    expect(screen.queryByText('Espacio alquilado')).not.toBeInTheDocument();
  });

  it('still shows a class as before when there are no blocks', () => {
    renderWith([]);

    expect(cards()).toHaveLength(3);
    expect(cards()[0]).toHaveTextContent('Sexy Style');
    expect(cards()[0]).not.toHaveTextContent('Profesor invitado');
  });
});

describe('Schedules with rented spaces on a wide screen', () => {
  beforeEach(() => mockViewport(true));

  it('puts the block in the column of its day, in time order', () => {
    renderWith([WITH_TEXT, WITHOUT_TEXT]);

    const tuesday = screen.getByRole('region', { name: 'Martes' });
    expect(within(tuesday).getAllByRole('article').map((card) => card.querySelector('time').textContent))
      .toEqual(['18:00', '19:00', '20:00', '20:30', '21:00']);
    expect(within(screen.getByRole('region', { name: 'Lunes' })).queryByText('Espacio alquilado'))
      .not.toBeInTheDocument();
  });

  it('adds a column for a day with only rented spaces', () => {
    renderWith([block({
      id: 'sala-1:2025-10-11:10:00', date: '2025-10-11', dayId: 'sabado', start: '10:00', end: '12:00',
    })]);

    const saturday = screen.getByRole('region', { name: 'Sábado' });
    expect(within(saturday).getByText('Espacio alquilado')).toBeInTheDocument();
    expect(within(saturday).queryByText('Sin clases este día.')).not.toBeInTheDocument();
  });
});
