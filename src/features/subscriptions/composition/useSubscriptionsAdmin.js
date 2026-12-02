/**
 * The packages and subscriptions admin adapter,
 * or `null` wherever there is none (no provider, backend off, other services in a test).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useSubscriptionsAdmin() {
  const { services } = useContext(BackendContext);
  return services?.subscriptionsAdmin ?? null;
}
