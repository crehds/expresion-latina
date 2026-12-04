/**
 * The courses with their names, cycles and slots, and the holidays, for the admin subscription
 * screens: `{ status: 'loading' | 'error' | 'ready', courses, holidays, teachers, rooms, reload }`.
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';

import useCoursesAdmin from '../../../catalog/composition/useCoursesAdmin';
import { loadCoursesData, namedCourses } from '../../../catalog/ui/CoursesAdminData';
import BackendContext from '../../../../shared/backend/BackendContext';

export default function useCoursesCatalog() {
  const coursesAdmin = useCoursesAdmin();
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const [state, setState] = useState({
    status: 'loading', courses: [], holidays: [], teachers: [], rooms: [],
  });

  const reload = useCallback(async () => {
    if (!catalog || !coursesAdmin) return;
    const result = await loadCoursesData(catalog, coursesAdmin);
    setState(result.ok
      ? {
        status: 'ready',
        courses: namedCourses(result.data),
        holidays: result.data.holidays.map((h) => ({ day: h.day, name: h.name })),
        teachers: result.data.teachers ?? [],
        rooms: result.data.rooms ?? [],
      }
      : {
        status: 'error', courses: [], holidays: [], teachers: [], rooms: [],
      });
  }, [catalog, coursesAdmin]);

  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}
