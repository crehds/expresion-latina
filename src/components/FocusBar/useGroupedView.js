import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

const VIEWS = ['overview', 'focus'];

/**
 * The state of an overview/focus screen (odd/tasks/admin-polish S11), kept in the
 * address so the back button restores it and a link can be shared: `view`
 * ('overview' | 'focus', or null when the address names none, so each screen picks
 * its own landing), `by` (the grouping) and `value` (the focused group's key). A
 * grouping the address lacks is the one this browser remembers, then `fallback`.
 * A `landing` grouping, when given, is the grouping while the address names no
 * view; its overview link then leaves the grouping to the remembered one.
 */
export default function useGroupedView({
  storageKey, groupings, fallback, landing = undefined,
}) {
  const [params, setParams] = useSearchParams();
  const [remembered] = useState(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      return groupings.includes(stored) ? stored : fallback;
    } catch {
      return fallback;
    }
  });

  const view = VIEWS.includes(params.get('view')) ? params.get('view') : null;
  const landed = view === null && landing !== undefined;
  const asked = params.get('by');
  let by = groupings.includes(asked) ? asked : remembered;
  if (landed) by = landing;
  const link = (next) => `?${new URLSearchParams(next)}`;

  return {
    view,
    by,
    value: params.get('value'),
    overviewTo: link(landed ? { view: 'overview' } : { view: 'overview', by }),
    focusTo: (value) => link({ view: 'focus', by, value }),
    chooseGrouping: (next) => {
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // Storage is only a convenience: the address still holds the choice.
      }
      setParams({ view: 'overview', by: next });
    },
  };
}
