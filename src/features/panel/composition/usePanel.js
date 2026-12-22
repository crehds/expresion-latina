/**
 * What the panel needs: the adapters it reads and a way to run one block's reads.
 */
import {
  useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

const NAMES = [
  'panelAdmin', 'catalog', 'coursesAdmin', 'subscriptionsAdmin', 'rentalsAdmin',
  'teacherPaymentsAdmin', 'courseAttendance', 'singleClassesAdmin',
];

/** The services, or `null` wherever the app has no backend; `catalog` is read once for all. */
export function usePanelServices() {
  const { services } = useContext(BackendContext);
  const read = useRef(null);
  const catalog = services?.catalog;
  // A failed read is dropped, so that a block's retry asks again.
  const loadCatalog = useCallback(() => {
    read.current ??= catalog.loadCatalog().then((result) => {
      if (!result.ok) read.current = null;
      return result;
    });
    return read.current;
  }, [catalog]);
  return NAMES.every((name) => services?.[name]) ? { ...services, loadCatalog } : null;
}

/**
 * One block's figures: `calls` returns the promises of its adapter reads and `figures` turns their
 * data into what the block shows. `data` is null while reading; a failure of any read is `failed`.
 * `key` names what is read (the month): a new one reads again and never shows the old figures.
 */
export function useBlock(key, calls, figures) {
  const [tries, setTries] = useState(0);
  const [done, setDone] = useState({ id: null });
  const id = `${key}|${tries}`;
  const latest = useRef({ calls, figures });
  latest.current = { calls, figures };

  useEffect(() => {
    let live = true;
    const read = async () => {
      let next = { id, failed: true };
      try {
        const results = await Promise.all(latest.current.calls());
        if (results.every((result) => result.ok)) {
          next = { id, data: await latest.current.figures(...results.map((r) => r.data)) };
        }
      } catch {
        // figures of an unreadable answer: said as a failed read
      }
      if (live) setDone(next);
    };
    read();
    return () => { live = false; };
  }, [id]);

  const current = done.id === id ? done : {};
  return {
    data: current.data ?? null,
    failed: Boolean(current.failed),
    retry: () => setTries((n) => n + 1),
  };
}
