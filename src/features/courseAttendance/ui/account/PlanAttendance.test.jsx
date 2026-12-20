import { render, screen, within } from '@testing-library/react';
import PlanAttendance from './PlanAttendance';

// Salsa, Mon and Wed 19:00-20:30, December 2026 (8, 9 and 25 are holidays).
const catalog = {
  courses: [{ id: 'c-1', ends_on: null }],
  courseCycles: [{
    id: 'y-1', course_id: 'c-1', starts_on: '2026-12-01', ends_on: '2026-12-31',
  }],
  cycleSlots: [1, 3].map((weekday) => ({
    id: `s-${weekday}`, cycle_id: 'y-1', weekday, starts_at: '19:00:00', ends_at: '20:30:00',
  })),
  holidays: ['2026-12-08', '2026-12-09', '2026-12-25'].map((day) => ({ day, name: 'Feriado' })),
  classCancellations: [],
};
const plan = {
  id: 'l-1', courseId: 'c-1', cycleId: 'y-1', firstClass: '2026-12-02', classCount: 4,
};
// Wednesday 16 December 19:00 moved to Saturday 19 at 13:00-14:30.
const postponed = {
  ...catalog,
  classPostponements: [{
    id: 'q-1', course_id: 'c-1', date: '2026-12-16', starts_at: '19:00:00', new_date: '2026-12-19', new_starts_at: '13:00:00', new_ends_at: '14:30:00',
  }],
};
const rows = () => within(screen.getByRole('list')).getAllByRole('listitem').map((li) => li.textContent);
const show = ({
  now = new Date('2026-12-20T12:00:00Z'), misses = undefined, catalog: shown = postponed,
} = {}) => render(
  <PlanAttendance
    plan={plan}
    title="Salsa · Principiantes"
    catalog={shown}
    absences={[]}
    makeups={[]}
    now={now}
    misses={misses}
  />,
);

describe('PlanAttendance with a postponed class (odd/tasks/class-postponements S3, S8)', () => {
  it('says where the original class went and gives the moved class its own row with its state', () => {
    show();

    expect(rows()).toEqual([
      'Mié 2 de diciembreAsistió',
      'Lun 7 de diciembreAsistió',
      'Lun 14 de diciembreAsistió',
      'Mié 16 de diciembrePostergada al sábado 19 de diciembre, 13:00',
      'Sáb 19 de diciembre, 13:00Asistió',
    ]);
    // The moved class is the plan's class: it does not use a make-up.
    expect(screen.getByText('Recuperaciones: 0 de 2 usadas')).toBeInTheDocument();
  });

  it('reads the moved class as "Inscrito" until it ends', () => {
    show({ now: new Date('2026-12-18T12:00:00Z') });

    expect(rows()[4]).toBe('Sáb 19 de diciembre, 13:00Inscrito');
  });

  it('reads the mark of the member as "No vino por la postergación", not as a fault', () => {
    show({ misses: [{ planId: 'l-1', postponementId: 'q-1' }, { planId: 'l-9', postponementId: 'q-1' }] });

    expect(rows()[4]).toBe('Sáb 19 de diciembre, 13:00No vino por la postergación');
    expect(screen.queryByText('Falta')).toBeNull();
  });

  it('lists the classes as before when nothing was postponed', () => {
    show({ catalog });

    expect(rows()).toEqual([
      'Mié 2 de diciembreAsistió',
      'Lun 7 de diciembreAsistió',
      'Lun 14 de diciembreAsistió',
      'Mié 16 de diciembreAsistió',
    ]);
  });
});
