/**
 * The signed-in member's own person adapter,
 * or `null` wherever there is none (no provider, backend off, other services in a test).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useMyPerson() {
  const { services } = useContext(BackendContext);
  return services?.myPerson ?? null;
}
