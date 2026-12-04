/**
 * The sign-up of a single class, with the versions of the notice and the terms the page shows.
 * `null` wherever there is no backend (no provider, backend off, other services in a test).
 */
import { useContext, useMemo } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';
import { CURRENT_NOTICE_VERSION } from '../../accounts/domain/noticeVersion';
import { CURRENT_TERMS_VERSION } from '../../accounts/domain/termsVersion';

export default function useSingleClassSignUp() {
  const { services } = useContext(BackendContext);
  const service = services?.singleClassSignUp ?? null;
  return useMemo(() => (service ? {
    /** `form`: classId, firstName, lastName, phone, email, marketing, website, token. */
    guest: (form) => service.signUpAsGuest({
      ...form, privacyVersion: CURRENT_NOTICE_VERSION, termsVersion: CURRENT_TERMS_VERSION,
    }),
    member: (classId) => service.signUpAsMember({ classId, termsVersion: CURRENT_TERMS_VERSION }),
  } : null), [service]);
}
