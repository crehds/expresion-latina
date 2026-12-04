/**
 * The admin's single-classes adapter of the running app, or `null` wherever there is none
 * (no provider, backend off, other services in a test).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useSingleClassesAdmin() {
  const { services } = useContext(BackendContext);
  return services?.singleClassesAdmin ?? null;
}
