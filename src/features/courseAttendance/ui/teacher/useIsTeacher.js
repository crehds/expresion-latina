/**
 * Whether the signed-in account is linked to an academy teacher (S6). The link is read for that
 * account only: an admin is not a teacher by being one. `null` while it is not known (loading,
 * signed out, no service); false when the read fails or finds no link.
 */
import { useEffect, useState } from 'react';
import useCourseAttendance from '../../composition/useCourseAttendance';

export default function useIsTeacher({ status, session }) {
  const service = useCourseAttendance();
  const userId = status === 'signed-in' ? session?.userId : undefined;
  const [linked, setLinked] = useState({ userId: null, isTeacher: null });

  useEffect(() => {
    if (!service || !userId) {
      return undefined;
    }
    let current = true;
    Promise.resolve()
      .then(() => service.myTeacher(userId))
      .then((result) => {
        if (current) setLinked({ userId, isTeacher: result.ok && result.data !== null });
      })
      .catch(() => {});
    return () => { current = false; };
  }, [service, userId]);

  return userId && linked.userId === userId ? linked.isTeacher : null;
}
