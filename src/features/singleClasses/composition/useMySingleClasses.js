/**
 * The member's and teacher's single-class adapter, or `null` wherever there is none
 * (no provider, backend off, other services in a test).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useMySingleClasses() {
  const { services } = useContext(BackendContext);
  return services?.mySingleClasses ?? null;
}
