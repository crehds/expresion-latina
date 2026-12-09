import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import './css/admin-bar.css';

/** The admin frame's top bar, handed out on a phone only: null on a wide screen and off it. */
export const AdminBarContext = createContext(null);

/** Whether the page's heading goes to the frame's top bar (a phone) instead of the page. */
export const useAdminBar = () => useContext(AdminBarContext) !== null;

/**
 * A page's own top bar on a phone, as the mockups draw it: its way back (a detail page), its
 * title as the level 1 heading with a grey subtitle, and its actions. It is the page's heading
 * moved, not copied: the page shows none of these itself while `useAdminBar()` is true, and this
 * renders nothing while it is false.
 */
export default function AdminBar({
  title,
  titleId = undefined,
  subtitle = undefined,
  back = undefined,
  children = undefined,
}) {
  const slot = useContext(AdminBarContext);
  if (!slot) return null;
  return createPortal(
    <div className="admin-bar">
      {back && (
        <Link className="admin-bar__back" to={back.to} aria-label={back.label}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
      )}
      <div className="admin-bar__text">
        <h1 className="admin-bar__title" id={titleId}>{title}</h1>
        {subtitle && <p className="admin-bar__subtitle">{subtitle}</p>}
      </div>
      {children && <div className="admin-bar__actions">{children}</div>}
    </div>,
    slot,
  );
}

AdminBar.propTypes = {
  title: PropTypes.string.isRequired,
  titleId: PropTypes.string,
  subtitle: PropTypes.string,
  back: PropTypes.shape({ to: PropTypes.string.isRequired, label: PropTypes.string.isRequired }),
  children: PropTypes.node,
};
