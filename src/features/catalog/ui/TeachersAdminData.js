/**
 * What the teachers list and the teacher page both read: the catalog and the account
 * links, loaded together. `reload` reads both again (after a save) without showing the
 * loading state; `retry` goes back to it. `admin` and `catalogReader` are `null`
 * wherever the screen has no adapter, and the screen then renders nothing.
 */
import { useCallback, useEffect, useState } from 'react';

import useTeachersAdmin, { useCatalogReader } from '../composition/useTeachersAdmin';

export default function useTeachersAdminData() {
  const admin = useTeachersAdmin();
  const catalogReader = useCatalogReader();
  const [state, setState] = useState({ phase: 'loading' });

  const reload = useCallback(async () => {
    const [catalog, links] = await Promise.all([
      catalogReader.loadCatalog(), admin.listAccountLinks(),
    ]);
    setState(catalog.ok && links.ok
      ? { phase: 'ready', catalog: catalog.data, links: links.data }
      : { phase: 'failed' });
  }, [admin, catalogReader]);

  const retry = () => { setState({ phase: 'loading' }); reload(); };

  useEffect(() => {
    if (admin && catalogReader) {
      reload();
    }
  }, [admin, catalogReader, reload]);

  return {
    admin, catalogReader, state, reload, retry,
  };
}
