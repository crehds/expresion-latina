import { sellableCourses } from './personFileModel';

const slot = (weekday, startsAt = '19:00', endsAt = '20:30') => ({
  id: `s${weekday}`, weekday, startsAt, endsAt,
});
const course = (id, name, cycles) => ({ id, name, cycles });
const cycle = (endsOn, slots) => ({
  id: `y-${endsOn}`, startsOn: '2026-12-01', endsOn, slots,
});

describe('sellableCourses', () => {
  const named = [
    course('c-2', 'Salsa · Principiantes', [cycle('2026-12-31', [slot(1), slot(3)])]),
    course('c-1', 'Bachata · Intermedio', [cycle('2026-12-31', [slot(2)])]),
    course('c-3', 'Kizomba · Intermedio', [cycle('2026-11-30', [slot(5)])]),
    course('c-4', 'Sin ciclo', []),
    course('c-5', 'Abierto', [{ ...cycle(null, [slot(1)]), endsOn: null }]),
    course('c-6', 'Ritmos Fit · Todos los niveles', [cycle('2026-12-31', [slot(1)])]),
    course('c-7', 'Ritmos Fit · Todos los niveles', [cycle('2026-12-31', [slot(6, '10:00', '11:00')])]),
  ];

  it('sorts by name and leaves out courses with no closed cycle that is not over', () => {
    expect(sellableCourses(named, '2026-12-02').map((c) => c.id))
      .toEqual(['c-1', 'c-6', 'c-7', 'c-2']);
  });

  it('tells same-name courses apart by days and hours, and only those', () => {
    const names = sellableCourses(named, '2026-12-02').map((c) => c.name);
    expect(names).toContain('Salsa · Principiantes');
    expect(names).toContain('Ritmos Fit · Todos los niveles · lunes, 19:00 a 20:30');
    expect(names).toContain('Ritmos Fit · Todos los niveles · sábado, 10:00 a 11:00');
  });
});
