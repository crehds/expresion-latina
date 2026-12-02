/**
 * The absences and make-ups of the member's confirmed plans, read once for all of them (RLS shows
 * a member only their own). `null` until read, and whenever it cannot be: the plans then show no
 * attendance rather than a wrong one.
 */
import { useEffect, useState } from 'react';
import useCourseAttendance from '../../composition/useCourseAttendance';

export default function useMyAttendance(planIds) {
  const service = useCourseAttendance();
  const key = planIds.join(',');
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!service || !key) {
      return undefined;
    }
    let current = true;
    Promise.resolve()
      .then(() => service.forPlans(key.split(',')))
      .then((result) => { if (current && result.ok) setData(result.data); })
      .catch(() => {});
    return () => { current = false; };
  }, [service, key]);

  return data;
}
