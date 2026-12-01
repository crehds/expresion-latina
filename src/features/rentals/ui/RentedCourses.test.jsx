import { render, screen, within } from '@testing-library/react';

import RentedCourses from './RentedCourses';

// A rented course that changes its hours mid-month: two cycles in December 2026.
const course = {
  id: 'c1',
  name: 'Salsa · Básico',
  cycles: [
    {
      startsOn: '2026-12-01', endsOn: '2026-12-15', monthlyPrice: null, slots: [{ weekday: 2, startsAt: '19:00', endsAt: '21:00' }],
    },
    {
      startsOn: '2026-12-16', endsOn: '2026-12-31', monthlyPrice: null, slots: [{ weekday: 4, startsAt: '19:00', endsAt: '21:00' }],
    },
  ],
};
const rates = [{
  roomId: 'sala-1', startsAt: '08:00', endsAt: '22:30', hourlyPrice: 40,
}];

it('a month split across two cycles is not shown as paid when only half its rent was paid', () => {
  render(
    <RentedCourses
      courses={[course]}
      holidays={[]}
      rates={rates}
      terms={[]}
      payments={[{
        id: 'p1', courseId: 'c1', month: '2026-12-01', amount: 240, method: 'cash', paidOn: '2026-12-01',
      }]}
      today="2026-12-20"
      onPay={() => {}}
    />,
  );
  const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => r.textContent);
  expect(rows).toHaveLength(1);
  // Every December class is rented (240 + 240 = 480); 240 paid leaves it pending.
  expect(rows.some((text) => text.includes('Pendiente'))).toBe(true);
});
