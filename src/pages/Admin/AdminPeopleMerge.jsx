import { useParams } from 'react-router-dom';

import PeopleMerge from '../../features/people/ui/merge/PeopleMerge';

/** The page that joins a guest flagged as a possible duplicate with the person it repeats. */
export default function AdminPeopleMerge() {
  const { personId } = useParams();
  return <PeopleMerge personId={personId} />;
}
