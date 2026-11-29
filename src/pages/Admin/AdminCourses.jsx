import { useId } from 'react';

import CoursesAdmin from '../../features/catalog/ui/CoursesAdmin';

/**
 * The courses of the academy, with their weekly slots and cycles: a section of
 * the admin frame, which brings the level 1 heading and the landmark.
 */
export default function AdminCourses() {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId}>
      <h2 className="heading-sm" id={titleId}>Cursos</h2>
      <CoursesAdmin />
    </section>
  );
}
