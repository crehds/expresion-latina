import {
  newsStatus, newsDates, visibilityLine, isActive,
} from './newsDates';

const TODAY = '2026-12-01';

describe('newsStatus', () => {
  it.each([
    ['2026-11-23', '2026-12-15', 'visible'],
    ['2026-12-01', '2026-12-01', 'visible'],
    ['2026-11-01', null, 'visible'],
    ['2026-12-14', null, 'scheduled'],
    ['2026-12-02', '2026-12-31', 'scheduled'],
    ['2026-11-07', '2026-11-30', 'expired'],
  ])('a poster from %s to %s is %s on %s', (showFrom, showUntil, status) => {
    expect(newsStatus({ showFrom, showUntil }, TODAY)).toBe(status);
  });

  it('lists visible and scheduled posters together, expired ones apart', () => {
    expect(isActive({ showFrom: '2026-12-14', showUntil: null }, TODAY)).toBe(true);
    expect(isActive({ showFrom: '2026-11-07', showUntil: '2026-11-15' }, TODAY)).toBe(false);
  });
});

describe('newsDates', () => {
  it.each([
    ['2026-11-23', '2026-12-15', 'Del 23 de noviembre al 15 de diciembre de 2026'],
    ['2026-11-07', '2026-11-15', 'Del 7 al 15 de noviembre de 2026'],
    ['2026-12-14', null, 'Desde el 14 de diciembre de 2026, sin fecha final'],
    ['2026-12-28', '2027-01-04', 'Del 28 de diciembre de 2026 al 4 de enero de 2027'],
    ['2026-12-24', '2026-12-24', 'El 24 de diciembre de 2026'],
  ])('writes %s to %s as "%s"', (showFrom, showUntil, text) => {
    expect(newsDates({ showFrom, showUntil })).toBe(text);
  });
});

describe('visibilityLine', () => {
  it.each([
    ['', '', 'Elige desde qué día se mostrará la novedad.', false],
    ['2026-12-10', '2026-12-09', 'La fecha final no puede ser antes de la inicial.', true],
    ['2026-11-07', '2026-11-15', 'Ya venció: no se muestra en la página de inicio.', false],
    ['2026-11-23', '2026-12-15', 'Se mostrará en la página de inicio desde el 23 de noviembre de 2026 hasta el 15 de diciembre de 2026. Hoy ya se ve.', false],
    ['2026-12-14', '', 'Se mostrará en la página de inicio desde el 14 de diciembre de 2026 y seguirá hasta que la elimines. Todavía no se ve.', false],
    ['2026-12-01', '', 'Se mostrará en la página de inicio desde el 1 de diciembre de 2026 y seguirá hasta que la elimines. Hoy ya se ve.', false],
  ])('from %s to %s says "%s"', (showFrom, showUntil, text, warning) => {
    expect(visibilityLine(showFrom, showUntil, TODAY)).toEqual({ text, warning });
  });
});
