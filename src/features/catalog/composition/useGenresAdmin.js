/**
 * What the genres screen works with: the admin adapter and the catalog reader,
 * or `null` wherever the app has no backend (the screen then renders nothing).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useGenresAdmin() {
  const { services } = useContext(BackendContext);
  const admin = services?.genresAdmin;
  const catalog = services?.catalog;
  return admin && catalog ? { admin, loadCatalog: catalog.loadCatalog } : null;
}
