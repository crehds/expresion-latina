import { useParams } from 'react-router-dom';

import TeacherDetail from '../../features/catalog/ui/TeacherDetail';

/** One teacher's page: the id comes from the URL; the screen renders its own admin page. */
export default function AdminTeacherDetail() {
  const { teacherId } = useParams();
  return <TeacherDetail teacherId={teacherId} />;
}
