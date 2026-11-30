/**
 * The adapters the teachers admin screen uses, from the running app's services.
 * Each is `null` wherever there is none (no provider, the backend off, a test
 * with other services), and the screen then renders nothing.
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useTeachersAdmin() {
  const { services } = useContext(BackendContext);
  return services?.teachersAdmin ?? null;
}

export function useCatalogReader() {
  const { services } = useContext(BackendContext);
  return services?.catalog ?? null;
}
