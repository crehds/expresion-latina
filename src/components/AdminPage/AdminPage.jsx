import { useId } from 'react';
import PropTypes from 'prop-types';

import Toolbar from '../Toolbar/Toolbar';

import './css/admin-page.css';

/** What an admin screen renders inside AdminFrame: a region named by its toolbar. */
export default function AdminPage({
  title,
  description = undefined,
  actions = undefined,
  children = undefined,
}) {
  const headingId = useId();
  return (
    <section className="admin-page" aria-labelledby={headingId}>
      <Toolbar title={title} headingId={headingId} description={description} actions={actions} />
      {children}
    </section>
  );
}

AdminPage.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  actions: PropTypes.node,
  children: PropTypes.node,
};
