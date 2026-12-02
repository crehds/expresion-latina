/**
 * The member's own person for Mi cuenta: { status: 'loading' | 'error' | 'ready', person, reload }.
 * `person` is null when the account has none yet. `status` stays 'idle' without the service.
 */
import { useCallback, useEffect, useState } from 'react';
import useMyPerson from '../../composition/useMyPerson';

export default function useAccountPerson(userId) {
  const myPerson = useMyPerson();
  const [state, setState] = useState({ status: 'loading', person: null });

  const reload = useCallback(async () => {
    if (!myPerson || !userId) {
      return;
    }
    const result = await myPerson.get(userId);
    setState(result.ok ? { status: 'ready', person: result.data } : { status: 'error', person: null });
  }, [myPerson, userId]);

  useEffect(() => { reload(); }, [reload]);

  return { enabled: Boolean(myPerson), ...state, reload };
}
