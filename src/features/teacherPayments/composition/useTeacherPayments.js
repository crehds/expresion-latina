/**
 * What the screen of payments to teachers needs: its admin adapter and the
 * catalog reader, each `null` wherever the app has no backend.
 */
import { useContext } from 'react';
import BackendContext from '../../../shared/backend/BackendContext';

export default function useTeacherPayments() {
  const { services } = useContext(BackendContext);
  return { admin: services?.teacherPaymentsAdmin ?? null, catalog: services?.catalog ?? null };
}
