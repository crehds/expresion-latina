/**
 * The admin adapter of the site's content, or `null` wherever the app has no
 * backend (the screens then render nothing).
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useSiteContentAdmin() {
  const { services } = useContext(BackendContext);
  return services?.siteContentAdmin ?? null;
}
