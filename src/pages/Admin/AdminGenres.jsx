import { useId } from 'react';

import GenresAdmin from '../../features/catalog/ui/GenresAdmin';

import './css/admin-members.css';

/** The genres the administrator keeps: a section of the admin frame with a level 2 heading. */
export default function AdminGenres() {
  const titleId = useId();

  return (
    <section className="admin-members" aria-labelledby={titleId}>
      <h2 className="heading-sm admin-members__title" id={titleId}>Géneros</h2>
      <GenresAdmin />
    </section>
  );
}
