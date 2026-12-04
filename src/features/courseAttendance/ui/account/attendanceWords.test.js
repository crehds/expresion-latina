import { longDay, shortDay, slotsText } from './attendanceWords';

describe('attendanceWords', () => {
  it('writes a class day short, as the mockups do', () => {
    expect(shortDay('2026-12-02')).toBe('Mié 2 de diciembre');
    expect(shortDay('2026-12-21')).toBe('Lun 21 de diciembre');
  });

  it('writes a class day long, with its year', () => {
    expect(longDay('2026-12-21')).toBe('Lunes 21 de diciembre de 2026');
  });

  it('lists the weekdays of a course from its slots, Monday first', () => {
    const slot = (weekday, startsAt = '19:00:00', endsAt = '20:30:00') => ({ weekday, startsAt, endsAt });

    expect(slotsText([slot(3), slot(1)])).toBe('lunes y miércoles, 19:00');
    expect(slotsText([slot(3), slot(1)], { withEnd: true })).toBe('lunes y miércoles, 19:00 a 20:30');
    expect(slotsText([slot(0, '10:00'), slot(1), slot(2)])).toBe('lunes y martes, 19:00; domingo, 10:00');
  });
});
