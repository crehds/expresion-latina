import { Navigate, useSearchParams } from 'react-router-dom';

import { useContent } from '../../../features/catalog/composition/ContentProvider';

/**
 * A teacher's card link: the teacher's own page. `pathname` (the page the link was on)
 * is no longer used: the profile is a page, not a panel over the page.
 */
// eslint-disable-next-line no-unused-vars
export const teacherProfileLink = (pathname) => (teacher) => ({
  to: `/teachers/${encodeURIComponent(teacher.id)}`,
});

/**
 * Keeps the links people shared before the profile became a page (?teacher=<id> on
 * Home, Clases or Horario) working: they now open the teacher's page. An unknown id
 * leaves the page as it is.
 */
export default function TeacherProfileOverlay() {
  const { getTeacherById } = useContent();
  const [searchParams] = useSearchParams();
  const teacherId = searchParams.get('teacher');
  const teacher = teacherId ? getTeacherById(teacherId) : null;
  if (!teacher) return null;
  return <Navigate to={`/teachers/${encodeURIComponent(teacher.id)}`} replace />;
}
