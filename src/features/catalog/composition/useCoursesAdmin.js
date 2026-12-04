/**
 * The courses admin adapter of the running app, or `null` wherever there is
 * none (no provider, backend off, a test with other services).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useCoursesAdmin() {
  const { services } = useContext(BackendContext);
  return services?.coursesAdmin ?? null;
}
