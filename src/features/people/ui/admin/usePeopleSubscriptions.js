/**
 * What each person has asked for or holds now, for the "Ahora tiene" column: a map of person id to
 * `[{ id, label, state }]` (pending and confirmed only), or `null` while unknown or when it cannot
 * be read, so the page falls back to its plain text. `refresh` reads again.
 */
import {
  useCallback, useEffect, useMemo, useState,
} from 'react';

import { subscriptionState } from '../../../subscriptions/domain/subscriptions';
import useSubscriptionsAdmin from '../../../subscriptions/composition/useSubscriptionsAdmin';
import { ORIGIN_LABEL } from '../../../subscriptions/ui/subscriptionsCopy';
import useCoursesCatalog from '../../../subscriptions/ui/admin/useCoursesCatalog';

const SHOWN = ['pending', 'confirmed'];

export default function usePeopleSubscriptions() {
  const admin = useSubscriptionsAdmin();
  const catalog = useCoursesCatalog();
  const [rows, setRows] = useState(null);

  const load = useCallback(async () => {
    if (!admin) return;
    try {
      const [list, details] = await Promise.all([admin.list({}), admin.listDetails({})]);
      setRows(list.ok && details.ok ? { list: list.data, details: details.data } : null);
    } catch {
      setRows(null);
    }
  }, [admin]);

  useEffect(() => { load(); }, [load]);

  return useMemo(() => {
    if (!rows || catalog.status !== 'ready') return null;
    const detailOf = new Map(rows.details.map((d) => [d.id, d]));
    const now = new Date();
    const byPerson = new Map();
    rows.list.forEach((row) => {
      const more = detailOf.get(row.id);
      const state = subscriptionState({
        status: row.status, expiresAt: more?.expiresAt ?? null, now,
      });
      if (!SHOWN.includes(state)) return;
      const course = catalog.courses.find((c) => c.id === more?.plans?.[0]?.courseId);
      const label = row.origin === 'course'
        ? (course?.name ?? ORIGIN_LABEL.course)
        : (row.packageName ?? ORIGIN_LABEL[row.origin]);
      const held = byPerson.get(row.personId) ?? [];
      byPerson.set(row.personId, [...held, { id: row.id, label, state }]);
    });
    return byPerson;
  }, [rows, catalog]);
}
