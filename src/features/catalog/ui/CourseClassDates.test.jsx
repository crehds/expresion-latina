import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import CourseClassDates from './CourseClassDates';

const ok = (data = null) => ({ ok: true, data });
const COURSE = {
  id: 'c-1',
  teacherId: 't-1',
  roomId: 'sala-1',
  endsOn: null,
  cycles: [{
    id: 'y-1',
    startsOn: '2026-12-01',
    endsOn: '2026-12-31',
    slots: [{
      id: 's-1', weekday: 3, startsAt: '19:00', endsAt: '20:30',
    }],
  }],
};

const show = (rooms) => {
  const coursesAdmin = {
    listCancellations: vi.fn(async () => ok([])),
    listReplacements: vi.fn(async () => ok([])),
    listPostponements: vi.fn(async () => ok([])),
    listPostponementMisses: vi.fn(async () => ok([])),
  };
  render(
    <MemoryRouter>
      <CourseClassDates
        course={COURSE}
        rooms={rooms}
        teachers={[]}
        today="2026-12-02"
        coursesAdmin={coursesAdmin}
        onChanged={vi.fn()}
      />
    </MemoryRouter>,
  );
};

describe('CourseClassDates: where a postponed class stays', () => {
  it('names the course\'s room in the Postergar panel', async () => {
    show([{ id: 'sala-1', name: 'Salón principal' }]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Postergar 2 de diciembre de 2026, 19:00' }));
    expect(within(screen.getByRole('form', { name: 'Postergar clase' })).getByText('Sigue en el Salón principal.'))
      .toBeInTheDocument();
  });

  it('says nothing about a room it does not know', async () => {
    show([]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Postergar 2 de diciembre de 2026, 19:00' }));
    expect(screen.queryByText(/^Sigue en el/)).not.toBeInTheDocument();
  });
});
