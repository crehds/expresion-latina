import formatPhone from './phone';

describe('formatPhone', () => {
  it('groups a Peruvian number as the mockups show it', () => {
    expect(formatPhone('+51987654321')).toBe('+51 987 654 321');
  });

  it('leaves any other number, and no number, as stored', () => {
    expect(formatPhone('+12025550123')).toBe('+12025550123');
    expect(formatPhone(null)).toBe(null);
  });
});
