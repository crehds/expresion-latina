/**
 * The Novedades screen's admin adapter, or `null` wherever the app has no
 * backend (the screen then renders nothing).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useNewsAdmin() {
  const { services } = useContext(BackendContext);
  return services?.newsAdmin ?? null;
}
