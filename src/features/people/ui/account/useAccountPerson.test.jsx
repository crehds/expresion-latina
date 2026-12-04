import { renderHook } from '@testing-library/react';
import BackendContext from '../../../../shared/backend/BackendContext';
import useAccountPerson from './useAccountPerson';

const setup = (userId) => {
  const myPerson = { get: vi.fn(async () => ({ ok: true, data: null })) };
  const wrapper = ({ children }) => (
    <BackendContext.Provider value={{ enabled: true, services: { myPerson } }}>
      {children}
    </BackendContext.Provider>
  );
  renderHook(() => useAccountPerson(userId), { wrapper });
  return myPerson;
};

describe('useAccountPerson', () => {
  it('requests nothing without a signed-in user', () => {
    expect(setup(undefined).get).not.toHaveBeenCalled();
  });

  it('reads the person of the signed-in user', () => {
    expect(setup('user-1').get).toHaveBeenCalledWith('user-1');
  });
});
