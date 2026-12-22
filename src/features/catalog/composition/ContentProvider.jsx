/**
 * The academy's content for the public pages, read from the database (S2, S11).
 *
 * It reads the catalog once, when it mounts, and builds the same collections,
 * lookups and schedule selectors the pages used to import from `src/data`, the
 * studio, the videos and the reviews among them. `useContent()` returns:
 * - `status`: 'loading', 'ready' or 'error', and `retry()`, which reads again;
 * - once `ready`, everything `createContent` and `createSelectors` return.
 *
 * There is no static fallback: without a configured backend, or when the read
 * fails, the status is 'error' and nothing else is set. Reading again keeps what is
 * already shown, also when it fails.
 * A read that outlives an unmount or a newer read is dropped.
 */
import PropTypes from 'prop-types';
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';

import { days } from '../../../data';
import createContent from '../../../data/content';
import createSelectors from '../../../data/selectors';
import BackendContext from '../../../shared/backend/BackendContext';
import { todayInLima } from '../../../shared/limaCalendar';
import rowsToAcademy from '../domain/academyRows';

const LOADING = { status: 'loading' };
const FAILED = { status: 'error' };

const noRetry = () => {};

export const ContentContext = createContext({ ...FAILED, retry: noRetry });

/** The value a ready provider hands out for an academy-shaped source. */
export function readyContent(source, retry = noRetry) {
  const content = createContent(source);
  return {
    status: 'ready', retry, ...content, ...createSelectors(content),
  };
}

export const useContent = () => useContext(ContentContext);

export default function ContentProvider({ children }) {
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const [state, setState] = useState(catalog ? LOADING : FAILED);
  // Counts the reads, so only the latest may write and an unmounted provider writes none.
  const latestRef = useRef(0);

  const load = useCallback(async () => {
    latestRef.current += 1;
    const mine = latestRef.current;
    if (!catalog) {
      setState(FAILED);
      return;
    }
    // A page that already shows the content keeps it while it is read again.
    setState((previous) => (previous.status === 'ready' ? previous : LOADING));
    let result;
    try {
      result = await catalog.loadCatalog();
    } catch {
      // The adapter never rejects; if it does, the page must not wait for ever.
      result = { ok: false };
    }
    if (latestRef.current !== mine) {
      return;
    }
    if (!result.ok) {
      setState((previous) => (previous.status === 'ready' ? previous : FAILED));
      return;
    }
    // shortcut: "today" is fixed when the catalog is read, a tab left open past
    // Lima midnight keeps yesterday's courses until reloaded; upgrade with a timer.
    setState({ status: 'ready', rows: result.data, today: todayInLima(new Date()) });
  }, [catalog]);

  useEffect(() => {
    load();
    return () => {
      latestRef.current += 1;
    };
  }, [load]);

  const value = useMemo(() => {
    if (state.status !== 'ready') {
      return { status: state.status, retry: load };
    }
    return readyContent({ days, ...rowsToAcademy(state.rows, { today: state.today, days }) }, load);
  }, [state, load]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

ContentProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
