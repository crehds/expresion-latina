import { useId } from 'react';
import PropTypes from 'prop-types';

import Toolbar from '../Toolbar/Toolbar';
import AdminBar, { useAdminBar } from './AdminBar';

import './css/admin-page.css';

/**
 * What an admin screen renders inside AdminFrame: a region named by its toolbar. On a phone the
 * toolbar moves to the frame's top bar (AdminBar), led by `back`, the way back of a detail page;
 * on a wide screen `back` is not drawn here: the page draws its own.
 */
export default function AdminPage({
  title,
  description = undefined,
  actions = undefined,
  back = undefined,
  children = undefined,
}) {
  const headingId = useId();
  const inBar = useAdminBar();
  return (
    <section className="admin-page" aria-labelledby={headingId}>
      {inBar ? (
        <AdminBar title={title} titleId={headingId} subtitle={description} back={back}>
          {actions}
        </AdminBar>
      ) : (
        <Toolbar title={title} headingId={headingId} description={description} actions={actions} />
      )}
      {children}
    </section>
  );
}

AdminPage.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  actions: PropTypes.node,
  back: PropTypes.shape({ to: PropTypes.string.isRequired, label: PropTypes.string.isRequired }),
  children: PropTypes.node,
};
