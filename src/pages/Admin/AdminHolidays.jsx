import { useId } from 'react';

import HolidaysAdmin from '../../features/catalog/ui/HolidaysAdmin';

import './css/admin-members.css';

/** The holidays the administrator keeps: a section of the admin frame with a level 2 heading. */
export default function AdminHolidays() {
  const titleId = useId();

  return (
    <section className="admin-members" aria-labelledby={titleId}>
      <h2 className="heading-sm admin-members__title" id={titleId}>Feriados</h2>
      <HolidaysAdmin />
    </section>
  );
}
