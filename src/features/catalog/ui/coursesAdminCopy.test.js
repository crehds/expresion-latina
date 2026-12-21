import { describe, expect, it } from 'vitest';

import { reasonLine } from './coursesAdminCopy';

const reason = (party, label, detail = null) => ({
  id: 'r', party, label, detail,
});

describe('reasonLine', () => {
  it('names who is responsible, the label in lower case and the detail', () => {
    expect(reasonLine(reason('teacher', 'Personal', 'Viaja a un congreso.')))
      .toBe('Motivo del profesor: personal. Viaja a un congreso.');
    expect(reasonLine(reason('academy', 'El encargado no abrió'))).toBe('Motivo de la academia: el encargado no abrió.');
    expect(reasonLine(reason('external', 'Paro'))).toBe('Motivo externo: paro.');
  });

  it('says only the detail for "other" and for a record without a reason', () => {
    expect(reasonLine(reason('other', 'Otro motivo', 'Ensayo de la compañía'))).toBe('Motivo: Ensayo de la compañía.');
    expect(reasonLine({
      id: null, party: null, label: null, detail: 'Congreso.',
    })).toBe('Motivo: Congreso.');
  });

  it('ends the sentence once', () => {
    expect(reasonLine(reason('teacher', 'Salud', 'Sigue mal..'))).toBe('Motivo del profesor: salud. Sigue mal..');
    expect(reasonLine(reason('teacher', 'Salud', '¿Vuelve?'))).toBe('Motivo del profesor: salud. ¿Vuelve?');
    expect(reasonLine(reason('teacher', 'Salud', 'Sin voz'))).toBe('Motivo del profesor: salud. Sin voz.');
  });

  it('is null when there is nothing to say', () => {
    expect(reasonLine(null)).toBeNull();
    expect(reasonLine(undefined)).toBeNull();
    expect(reasonLine({ party: null, label: null, detail: null })).toBeNull();
  });
});
