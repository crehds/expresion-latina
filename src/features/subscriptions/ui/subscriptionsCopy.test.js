import {
  METHOD_LABEL, ORIGIN_LABEL, PLAN_LABEL, STATE_LABEL, formatSoles,
} from './subscriptionsCopy';

describe('subscriptionsCopy', () => {
  it('names every state, method, origin and plan kind the database stores', () => {
    expect(Object.keys(STATE_LABEL)).toEqual(['pending', 'confirmed', 'rejected', 'cancelled', 'expired']);
    expect(Object.keys(METHOD_LABEL)).toEqual(['cash', 'qr', 'transfer', 'card']);
    expect(Object.keys(ORIGIN_LABEL)).toEqual(['course', 'package', 'custom', 'compensation', 'single']);
    expect(Object.keys(PLAN_LABEL)).toEqual(['full', 'partial']);
  });

  it('reads a compensation origin as "Compensación"', () => {
    expect(ORIGIN_LABEL.compensation).toBe('Compensación');
  });

  it('formats soles with two decimals', () => {
    expect(formatSoles(160)).toBe('S/ 160.00');
    expect(formatSoles('180.5')).toBe('S/ 180.50');
  });
});
