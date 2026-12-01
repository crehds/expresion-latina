import { NavLink, Outlet } from 'react-router-dom';

import Page from '../../components/Page/Page';
import KeepaliveBanner from '../../features/membership/ui/KeepaliveBanner';

import './css/admin-frame.css';

// The admin pages that exist, in two groups (odd/tasks/business-model-d2-rentals
// S8): what the academy runs, and the rentals of its room. A page joins by being
// added here, next to the route that shows it.
const ADMIN_GROUPS = [
  {
    id: 'academy',
    label: 'Academia',
    pages: [
      { to: '/admin/members', label: 'Miembros' },
      { to: '/admin/attendance', label: 'Asistencia' },
      { to: '/admin/courses', label: 'Cursos' },
      { to: '/admin/teachers', label: 'Profesores' },
      { to: '/admin/genres', label: 'Géneros' },
      { to: '/admin/holidays', label: 'Feriados' },
    ],
  },
  {
    id: 'rentals',
    label: 'Alquileres',
    pages: [
      { to: '/admin/rentals', label: 'Alquileres' },
      { to: '/admin/renters', label: 'Arrendatarios' },
    ],
  },
];

const linkClass = ({ isActive }) => (
  isActive ? 'admin-frame__link admin-frame__link--active' : 'admin-frame__link'
);

/**
 * The frame every admin page shares (Design: D10): the heading of the area, the
 * sub-navigation between the admin pages, and the room above the page for what
 * concerns all of them.
 *
 * It is the element of a layout route, and `Outlet` is where the page of the
 * current route goes. The route sits behind the admin guard, so the frame never
 * renders for anyone else, and each page brings only its own content (a
 * section with a level 2 heading) and never a heading or a landmark of its own.
 *
 * The keep-alive notice, which tells the administrator that the project has not
 * been pinged lately, sits between the sub-navigation and the page, so that it
 * reaches every admin page. The frame stays mounted while the administrator moves
 * between the pages, so the notice reads the heartbeat once for the whole visit.
 */
export default function AdminFrame() {
  return (
    <Page title="Administración" className="admin-frame">
      <nav className="admin-frame__nav" aria-label="Secciones de administración">
        {ADMIN_GROUPS.map(({ id, label, pages }) => (
          <div key={id} role="group" aria-labelledby={`admin-nav-${id}`} className="admin-frame__group">
            <p id={`admin-nav-${id}`} className="admin-frame__group-title text-sm">{label}</p>
            <ul className="admin-frame__links">
              {pages.map(({ to, label: pageLabel }) => (
                <li key={to}>
                  <NavLink className={linkClass} to={to}>{pageLabel}</NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <KeepaliveBanner />
      <Outlet />
    </Page>
  );
}
