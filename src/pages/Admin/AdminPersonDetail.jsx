import { useParams } from 'react-router-dom';

import PersonFile from '../../features/people/ui/file/PersonFile';

/** The admin's file of one person: the id comes from the URL; the screen renders its own page. */
export default function AdminPersonDetail() {
  const { personId } = useParams();
  return <PersonFile personId={personId} />;
}
