import { OPENING, isWithinOpeningHours, toMinutes } from './openingHours';

describe('openingHours', () => {
  it('opens from 08:00 to 22:30 (S2)', () => {
    expect(OPENING).toEqual({ startsAt: '08:00', endsAt: '22:30' });
  });

  it('accepts a block inside the hours, touching either edge', () => {
    expect(isWithinOpeningHours('08:00', '10:00')).toBe(true);
    expect(isWithinOpeningHours('20:30', '22:30')).toBe(true);
  });

  it('refuses a block starting early, ending late or not ending after it starts', () => {
    expect(isWithinOpeningHours('07:59', '09:00')).toBe(false);
    expect(isWithinOpeningHours('21:00', '22:31')).toBe(false);
    expect(isWithinOpeningHours('10:00', '10:00')).toBe(false);
    expect(isWithinOpeningHours('11:00', '10:00')).toBe(false);
  });

  it('reads database times with seconds', () => {
    expect(isWithinOpeningHours('08:00:00', '22:30:00')).toBe(true);
    expect(toMinutes('19:30:00')).toBe(1170);
  });
});
