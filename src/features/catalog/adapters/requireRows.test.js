import requireRows from './requireRows';

describe('requireRows', () => {
  it('passes rows and errors through, and turns an empty answer into P0002', () => {
    const rows = { data: [{ id: 'a' }], error: null };
    const failure = { data: null, error: { code: '42501' } };
    expect(requireRows(rows)).toBe(rows);
    expect(requireRows(failure)).toBe(failure);
    expect(requireRows({ data: [], error: null }).error.code).toBe('P0002');
    expect(requireRows({ data: null, error: null }).error.code).toBe('P0002');
  });
});
