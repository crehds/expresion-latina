/**
 * The names a member's requests need from the public catalog: the course ("Salsa · Principiantes")
 * and the first day of its cycle, plus the rows as `catalog` for the member's attendance. Read
 * once; `null` until it is read and whenever it cannot be, so the sections keep their plain words.
 */
import { useContext, useEffect, useState } from 'react';
import { cycleMonth } from '../../../catalog/domain/monthRows';
import BackendContext from '../../../../shared/backend/BackendContext';

export default function useCatalogNames() {
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const [names, setNames] = useState(null);

  useEffect(() => {
    let current = true;
    if (!catalog) {
      return undefined;
    }
    Promise.resolve()
      .then(() => catalog.loadCatalog())
      .then((result) => {
        if (!current || !result?.ok) {
          return;
        }
        const { genres, courses, courseCycles } = result.data;
        const genre = new Map(genres.map((g) => [g.id, g.name]));
        setNames({
          catalog: result.data,
          courses: new Map(courses.map((c) => [
            c.id, [genre.get(c.genre_id), c.level].filter(Boolean).join(' · '),
          ])),
          cycles: new Map(courseCycles.map((c) => [
            c.id, cycleMonth({ startsOn: c.starts_on, endsOn: c.ends_on ?? null }),
          ])),
        });
      })
      .catch(() => {});
    return () => { current = false; };
  }, [catalog]);

  return names;
}
