/**
 * The genres, teachers and holidays the single-class screens read from the catalog, as the admin
 * course pages do: `{ status: 'loading' | 'error' | 'ready', genres, teachers, holidays, reload }`.
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';

import BackendContext from '../../../../shared/backend/BackendContext';

const EMPTY = {
  status: 'loading', genres: [], teachers: [], holidays: [],
};

export default function useClassOptions() {
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const [state, setState] = useState(EMPTY);

  const reload = useCallback(async () => {
    if (!catalog) return;
    const result = await catalog.loadCatalog();
    setState(result.ok
      ? {
        status: 'ready',
        genres: result.data.genres.map((g) => ({ id: g.id, name: g.name })),
        teachers: result.data.teachers.map((t) => ({ id: t.id, name: t.name })),
        holidays: result.data.holidays.map((h) => ({ day: h.day, name: h.name })),
      }
      : { ...EMPTY, status: 'error' });
  }, [catalog]);

  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
