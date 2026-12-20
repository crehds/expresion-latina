import { describe, expect, it } from 'vitest';
import {
  CLASS_STATE_LABEL, NO_MAKEUPS, classDay, makeupUsageLine, recoveredLine,
} from './courseAttendanceCopy';

describe('courseAttendanceCopy', () => {
  it('names each class state as the mockups do', () => {
    expect(CLASS_STATE_LABEL).toEqual({
      enrolled: 'Inscrito', attended: 'Asistió', absent: 'Falta', cancelled: 'Cancelada', postponed: 'Postergada', 'postponement-miss': 'No vino por la postergación',
    });
  });

  it('says a class day without a comma: "lunes 21 de diciembre"', () => {
    expect(classDay('2026-12-21')).toBe('lunes 21 de diciembre');
  });

  it('says where an absence was recovered', () => {
    expect(recoveredLine({ date: '2026-12-23', startsAt: '19:00' })).toBe('Recuperada el miércoles 23 de diciembre');
  });

  it('says how many make-ups were used, or that they do not apply', () => {
    expect(makeupUsageLine({
      applies: true, used: 1, remaining: 1, limit: 2,
    })).toBe('Recuperaciones: 1 de 2 usadas');
    expect(makeupUsageLine({
      applies: false, used: 0, remaining: 2, limit: 2,
    })).toBe(NO_MAKEUPS);
    expect(NO_MAKEUPS).toBe('Recuperaciones: no aplican');
  });
});
