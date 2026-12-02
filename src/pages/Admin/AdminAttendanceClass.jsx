import { useParams } from 'react-router-dom';

import ClassRoster from '../../features/courseAttendance/ui/admin/ClassRoster';

/** One class of a course: who is enrolled, who makes it up, and its absences. */
export default function AdminAttendanceClass() {
  const { courseId, date, startsAt } = useParams();
  return <ClassRoster courseId={courseId} date={date} startsAt={startsAt} />;
}
