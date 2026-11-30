import PropTypes from 'prop-types';
import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

import useGroupedView from './useGroupedView';

const KEY = 'test-grouping';

let latest;
function Probe({ landing = undefined }) {
  latest = useGroupedView({
    storageKey: KEY, groupings: ['day', 'genre'], fallback: 'day', landing,
  });
  return <p data-testid="state">{`${latest.view}|${latest.by}|${latest.value}`}</p>;
}

Probe.propTypes = { landing: PropTypes.string };

function renderAt(url, landing = undefined) {
  const router = createMemoryRouter(
    [{ path: '/list', element: <Probe landing={landing} /> }],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const state = () => screen.getByTestId('state').textContent;

describe('useGroupedView', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('reads the view, the grouping and the value from the address', () => {
    renderAt('/list?view=focus&by=genre&value=Salsa');
    expect(state()).toBe('focus|genre|Salsa');
  });

  it('names no view when the address has none, and falls back to the fallback grouping', () => {
    renderAt('/list');
    expect(state()).toBe('null|day|null');
  });

  it('builds the links of the overview and of a focused group, keeping the grouping', () => {
    renderAt('/list?by=genre');
    expect(latest.overviewTo).toBe('?view=overview&by=genre');
    expect(latest.focusTo('Salsa y más')).toBe('?view=focus&by=genre&value=Salsa+y+m%C3%A1s');
  });

  it('chooses a grouping into the address, as a new step the back button undoes, and remembers it', async () => {
    const router = renderAt('/list?view=focus&by=day&value=2026-10-26');
    act(() => latest.chooseGrouping('genre'));
    expect(state()).toBe('overview|genre|null');
    expect(window.localStorage.getItem(KEY)).toBe('genre');
    await act(() => router.navigate(-1));
    expect(state()).toBe('focus|day|2026-10-26');
  });

  it('uses the remembered grouping when the address has none, and ignores an unknown one', () => {
    window.localStorage.setItem(KEY, 'genre');
    renderAt('/list?by=room');
    expect(state()).toBe('null|genre|null');
  });

  it('ignores a remembered value that is no grouping and an unknown view', () => {
    window.localStorage.setItem(KEY, 'room');
    renderAt('/list?view=table');
    expect(state()).toBe('null|day|null');
  });

  it('lands on the landing grouping whatever is remembered, its overview link leaving the grouping to memory', () => {
    window.localStorage.setItem(KEY, 'genre');
    renderAt('/list?by=genre', 'day');
    expect(state()).toBe('null|day|null');
    expect(latest.overviewTo).toBe('?view=overview');
    expect(latest.focusTo('2026-10-26')).toBe('?view=focus&by=day&value=2026-10-26');
  });

  it('takes the remembered grouping once the address names a view', () => {
    window.localStorage.setItem(KEY, 'genre');
    renderAt('/list?view=overview', 'day');
    expect(state()).toBe('overview|genre|null');
  });

  it('works on the fallback when the storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    renderAt('/list');
    expect(state()).toBe('null|day|null');
    act(() => latest.chooseGrouping('genre'));
    expect(state()).toBe('overview|genre|null');
  });
});
