import { renderHook } from '@testing-library/react';
import PropTypes from 'prop-types';

import BackendContext from '../../../shared/backend/BackendContext';
import useMyPerson from './useMyPerson';
import usePeopleAdmin from './usePeopleAdmin';

function providerFor(value) {
  function Provider({ children }) {
    return <BackendContext.Provider value={value}>{children}</BackendContext.Provider>;
  }
  Provider.propTypes = { children: PropTypes.node.isRequired };
  return Provider;
}

describe.each([
  ['usePeopleAdmin', usePeopleAdmin, 'peopleAdmin'],
  ['useMyPerson', useMyPerson, 'myPerson'],
])('%s', (_name, useHook, key) => {
  it('returns the adapter the services carry', () => {
    const adapter = { marker: true };
    const { result } = renderHook(() => useHook(), {
      wrapper: providerFor({ enabled: true, services: { [key]: adapter } }),
    });
    expect(result.current).toBe(adapter);
  });

  it('returns null without a provider, with the backend off, or without that adapter', () => {
    expect(renderHook(() => useHook()).result.current).toBeNull();
    expect(renderHook(() => useHook(), {
      wrapper: providerFor({ enabled: false, services: null }),
    }).result.current).toBeNull();
    expect(renderHook(() => useHook(), {
      wrapper: providerFor({ enabled: true, services: { auth: {} } }),
    }).result.current).toBeNull();
  });
});
