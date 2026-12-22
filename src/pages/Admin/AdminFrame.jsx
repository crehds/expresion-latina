/* eslint-disable jsx-a11y/click-events-have-key-events,
   jsx-a11y/no-static-element-interactions,
   jsx-a11y/no-noninteractive-element-interactions --
   the scrim and the menu's link click are pointer shortcuts; Esc and the buttons serve the keys. */
import {
  Suspense, useEffect, useRef, useState,
} from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import Button from '../../components/Button/Button';
import Loader from '../../components/Loader/Loader';
import { useHidePublicChrome } from '../../composition/PublicLayout';
import KeepaliveBanner from '../../features/membership/ui/KeepaliveBanner';

import './css/admin-frame.css';

// The admin pages that exist, in two groups (odd/tasks/business-model-d2-rentals
// S8): what the academy runs, and the rentals of its room. A page joins by being
// added here, next to the route that shows it. An entry stays current on the
// addresses under it (a person's page marks "Personas"), unless it has `end`.
// The first entry stands on its own, above the groups; `end` keeps it from matching every page.
const PANEL = { to: '/admin', label: 'Panel', end: true };
const ADMIN_GROUPS = [
  {
    id: 'academy',
    label: 'Academia',
    pages: [
      { to: '/admin/people', label: 'Personas' },
      { to: '/admin/subscriptions', label: 'Inscripciones' },
      { to: '/admin/attendance', label: 'Asistencia' },
      { to: '/admin/single-classes', label: 'Clases sueltas' },
      { to: '/admin/courses', label: 'Cursos' },
      { to: '/admin/packages', label: 'Paquetes' },
      { to: '/admin/teachers', label: 'Profesores' },
      { to: '/admin/teacher-payments', label: 'Pagos a profesores' },
      { to: '/admin/genres', label: 'Géneros' },
      { to: '/admin/holidays', label: 'Feriados' },
      { to: '/admin/news', label: 'Novedades' },
      { to: '/admin/videos', label: 'Videos' },
      { to: '/admin/reviews', label: 'Reseñas' },
      { to: '/admin/studio', label: 'Datos del estudio' },
    ],
  },
  {
    id: 'rentals',
    label: 'Alquileres',
    pages: [
      // `end`: Lista and Tarifas live under its address.
      { to: '/admin/rentals', label: 'Calendario', end: true },
      { to: '/admin/rentals/list', label: 'Lista' },
      { to: '/admin/renters', label: 'Arrendatarios' },
      { to: '/admin/rentals/rates', label: 'Tarifas' },
    ],
  },
];

// The phone layout: the top bar with the drawer's button, which each page fills (AdminBar).
const PHONE = '(max-width: 899.98px)';

const linkClass = ({ isActive }) => (
  isActive ? 'admin-frame__link admin-frame__link--active' : 'admin-frame__link'
);

/**
 * The layout of the admin area (Design: D10), apart from the public site: a menu
 * on the left and the page beside it. It lifts the public header and footer off
 * while it is mounted, and it is mounted only for an administrator, because it
 * sits behind the admin guard: anyone else gets what the guard shows, public
 * header and footer included.
 *
 * The heading of the area is the brand line of the menu, and the menu is the
 * sub-navigation between the admin pages. Below 900px the menu is a drawer that a
 * top bar opens: Esc, its close button, a click outside and choosing a link close
 * it. The one `main` holds the keep-alive notice, which tells the administrator
 * that the project has not been pinged lately, and then the page of the current
 * route (`Outlet`); each page brings only its own content (a section with a level
 * 2 heading) and never a landmark of its own. On a phone the frame hands its top
 * bar to the page (AdminBarContext): the page's heading moves there as the level 1
 * heading, with its subtitle, its actions and, on a detail page, its way back in
 * place of the menu button (odd/tasks/d4-follow-ups S8). The frame stays mounted
 * while the administrator moves between the pages, so the notice reads the
 * heartbeat once for the whole visit.
 */
export default function AdminFrame() {
  useHidePublicChrome();
  const [open, setOpen] = useState(false);
  const openerRef = useRef(null);
  const closeRef = useRef(null);
  const mainRef = useRef(null);
  const [phone, setPhone] = useState(() => window.matchMedia?.(PHONE)?.matches ?? false);
  const [slot, setSlot] = useState(null);

  // matchMedia may be absent or partial: the page then keeps its heading, as on a wide screen.
  useEffect(() => {
    const query = window.matchMedia?.(PHONE);
    const onChange = (event) => setPhone(event.matches);
    query?.addEventListener?.('change', onChange);
    return () => query?.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current.focus();
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    // Past the breakpoint the menu is the sidebar: end the drawer state so the page is not inert.
    // matchMedia may be absent: the drawer then simply stays until it is closed.
    const wide = window.matchMedia?.('(min-width: 900px)');
    const onChange = (event) => { if (event.matches) setOpen(false); };
    wide?.addEventListener?.('change', onChange);
    document.addEventListener('keydown', onKeyDown);
    // Runs after the page is reachable again: an inert button cannot take focus.
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      wide?.removeEventListener?.('change', onChange);
      // Past the breakpoint the opener is `display: none`: keep focus on the page instead.
      const opener = openerRef.current;
      if (opener && getComputedStyle(opener).display !== 'none') opener.focus();
      else mainRef.current?.focus();
    };
  }, [open]);

  const close = () => setOpen(false);
  // While the drawer is open nothing outside it is reachable (`inert=""` is React 18's form).
  const inert = open ? '' : undefined;

  return (
    <div className={open ? 'admin-frame admin-frame--open' : 'admin-frame'}>
      <div className="admin-frame__bar" inert={inert}>
        {/* An icon, as on the mockups: the page's title takes the room beside it. */}
        <Button
          ref={openerRef}
          variant="ghost"
          className="admin-frame__opener"
          aria-label="Abrir el menú"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </Button>
        <h1 className="heading-xs admin-frame__title">Administración</h1>
        <div ref={setSlot} className="admin-frame__page-bar" />
      </div>
      {/* The scrim is a pointer shortcut: Esc and the close button serve the keyboard. */}
      <div className="admin-frame__scrim" onClick={close} />
      <div className="admin-frame__side">
        <div className="admin-frame__side-head">
          <p className="heading-xs admin-frame__brand">Administración</p>
          {/* An icon, as on the mockup: words beside the brand line wrapped at 390px. */}
          <Button
            ref={closeRef}
            variant="ghost"
            className="admin-frame__closer"
            aria-label="Cerrar el menú"
            onClick={close}
          >
            <i className="icon-x" aria-hidden="true" />
          </Button>
        </div>
        {/* Choosing a link closes the drawer: the click that bubbles up here is on a link. */}
        <nav
          className="admin-frame__nav"
          aria-label="Secciones de administración"
          onClick={(event) => { if (event.target.closest('a')) setOpen(false); }}
        >
          <NavLink className={linkClass} to={PANEL.to} end={PANEL.end}>{PANEL.label}</NavLink>
          {ADMIN_GROUPS.map(({ id, label, pages }) => (
            <div key={id} role="group" aria-labelledby={`admin-nav-${id}`} className="admin-frame__group">
              <p id={`admin-nav-${id}`} className="admin-frame__group-title text-sm">{label}</p>
              <ul className="admin-frame__links">
                {pages.map(({ to, label: pageLabel, end }) => (
                  <li key={to}>
                    <NavLink className={linkClass} to={to} end={end}>{pageLabel}</NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <Link className="admin-frame__link admin-frame__back" to="/">
            <i className="icon-arrow-left" aria-hidden="true" />
            Volver al sitio
          </Link>
        </nav>
      </div>
      <main ref={mainRef} className="admin-frame__main" tabIndex={-1} inert={inert}>
        <KeepaliveBanner />
        {/* Own boundary: a loading page must not suspend the frame, which hides the header. */}
        <Suspense fallback={<Loader loaderName="grid" />}>
          <AdminBarContext.Provider value={phone ? slot : null}>
            <Outlet />
          </AdminBarContext.Provider>
        </Suspense>
      </main>
    </div>
  );
}
