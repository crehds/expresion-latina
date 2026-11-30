import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { withContent } from '../../../features/catalog/composition/contentTestUtils';
import academy from '../../../data/academy.json';
import TodayStrip from './TodayStrip';

// A Tuesday, so "today" is a day the academy teaches.
const TUESDAY = new Date('2025-10-07T12:00:00');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TUESDAY);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('TodayStrip', () => {
  it("lists today's classes", () => {
    render(<TodayStrip />, { wrapper: withContent(MemoryRouter) });

    expect(screen.getByRole('heading', { name: 'Hoy, martes' })).toBeInTheDocument();
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
  });

  it('points each teacher at the home page with that teacher in the address', () => {
    render(<TodayStrip />, { wrapper: withContent(MemoryRouter) });

    screen.getAllByRole('article').forEach((card) => {
      const link = within(card).getByRole('link');
      expect(link.getAttribute('href')).toMatch(/^\/\?teacher=[\w-]+$/);
    });
  });

  // 2025-10-07 is the Tuesday the clock is set to; S7: no classes on a holiday.
  it('shows no classes on a holiday and rolls on to the next open day', () => {
    const source = { ...academy, holidays: [{ day: '2025-10-07', name: 'Feriado' }] };
    render(<TodayStrip />, { wrapper: withContent(MemoryRouter, source) });

    expect(screen.queryByRole('heading', { name: 'Hoy, martes' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Próxima clase: Miércoles' })).toBeInTheDocument();
  });
});
