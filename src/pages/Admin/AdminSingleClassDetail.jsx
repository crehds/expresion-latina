import { useParams } from 'react-router-dom';

import SingleClassDetail from '../../features/singleClasses/ui/admin/SingleClassDetail';

/** One single class: the id comes from the URL; the screen renders its own admin page. */
export default function AdminSingleClassDetail() {
  const { classId } = useParams();
  return <SingleClassDetail classId={classId} />;
}
