import { useParams } from 'react-router-dom';

import CourseDetail from '../../features/catalog/ui/CourseDetail';

/** One course of the academy: its data, schedule, summary and cycles. */
export default function AdminCourseDetail() {
  const { courseId } = useParams();
  return <CourseDetail courseId={courseId} />;
}
