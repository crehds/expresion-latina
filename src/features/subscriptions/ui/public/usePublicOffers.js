/**
 * Reads the public catalog (courses, cycles with their price, slots, holidays) and the packages
 * once, and words what the web offers now (`buildOffers`). `status` is 'loading', 'ready',
 * 'error', or 'off' when there is no backend; `reload()` reads again, which is how a page
 * moves to the new offer when the one it showed is gone.
 *
 * The cycle price is read through `catalog.loadCatalog`, whose `courseCycles` rows carry
 * `monthly_price`; the clock is read when the catalog is.
 */
import {
  useCallback, useContext, useEffect, useRef, useState,
} from 'react';

import BackendContext from '../../../../shared/backend/BackendContext';
import buildOffers from './offers';

const NONE = { courses: [], packages: [] };

export default function usePublicOffers() {
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const subscriptions = services?.mySubscriptions ?? null;
  const [state, setState] = useState({ status: catalog && subscriptions ? 'loading' : 'off', offers: NONE });
  const latest = useRef(0);

  const load = useCallback(async () => {
    latest.current += 1;
    const mine = latest.current;
    if (!catalog || !subscriptions) return;
    setState((previous) => ({ ...previous, status: 'loading' }));
    let answers;
    try {
      answers = await Promise.all([catalog.loadCatalog(), subscriptions.listPackages()]);
    } catch {
      answers = [{ ok: false }];
    }
    if (latest.current !== mine) return;
    const [rows, packages] = answers;
    setState(rows.ok && packages.ok
      ? { status: 'ready', offers: buildOffers({ rows: rows.data, packages: packages.data, now: new Date() }) }
      : { status: 'error', offers: NONE });
  }, [catalog, subscriptions]);

  useEffect(() => {
    load();
    return () => { latest.current += 1; };
  }, [load]);

  return { ...state, reload: load };
}
