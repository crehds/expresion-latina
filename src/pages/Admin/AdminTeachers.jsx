import { useId } from 'react';

import TeachersAdmin from '../../features/catalog/ui/TeachersAdmin';
import { TITLE } from '../../features/catalog/ui/teachersAdminCopy';

import './css/admin-members.css';

/** The teachers and their accounts: a section of the admin frame, with its own level 2 heading. */
export default function AdminTeachers() {
  const titleId = useId();

  return (
    <section className="admin-members" aria-labelledby={titleId}>
      <h2 className="heading-sm admin-members__title" id={titleId}>{TITLE}</h2>
      <TeachersAdmin />
    </section>
  );
}
