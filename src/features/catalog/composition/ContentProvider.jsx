/**
 * The academy's content for the public pages, read from the database (S2, S11).
 *
 * It reads the catalog once, when it mounts, and builds the same collections,
 * lookups and schedule selectors the pages used to import from `src/data`. The
 * studio, the videos and the reviews stay static until their own delivery, so
 * they come from academy.json beside the rows. `useContent()` returns:
 * - `status`: 'loading', 'ready' or 'error', and `retry()`, which reads again;
 * - once `ready`, everything `createContent` and `createSelectors` return.
 *
 * There is no static fallback for the entities that moved: without a configured
 * backend, or when the read fails, the status is 'error' and nothing else is set.
 * A read that outlives an unmount or a newer read is dropped.
 */
import PropTypes from 'prop-types';
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';

import academy from '../../../data/academy.json';
import createContent from '../../../data/content';
import { createSelectors } from '../../../data/selectors';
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
    setState(LOADING);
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
    // shortcut: "today" is fixed when the catalog is read, a tab left open past
    // Lima midnight keeps yesterday's courses until reloaded; upgrade with a timer.
    setState(result.ok ? { status: 'ready', rows: result.data, today: todayInLima(new Date()) } : FAILED);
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
    const mapped = rowsToAcademy(state.rows, { today: state.today, days: academy.days });
    return readyContent({ ...academy, ...mapped }, load);
  }, [state, load]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

ContentProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
