/**
 * One block of the panel: a named region with its heading, what it opens, and its own loading
 * and error, so that a failed read leaves the rest of the page standing.
 */
import { useId } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import '../../../components/Button/css/button.css';
import PageState from '../../../components/PageState/PageState';
import * as copy from './panelCopy';

export default function PanelBlock({
  title, level = 3, lead = undefined, link = undefined, block, what, children,
}) {
  const id = useId();
  const Heading = `h${level}`;
  return (
    <section className="panel-block" aria-labelledby={id}>
      <div className="panel-block__head">
        <div>
          <Heading className="panel-block__title" id={id}>{title}</Heading>
          {lead && <p className="panel__muted">{lead}</p>}
        </div>
        {link && <Link className="button button--secondary button--sm" to={link.to}>{link.label}</Link>}
      </div>
      {block.failed && (
        <div className="panel-block__body">
          <PageState kind="error" message={copy.loadError(what)} onRetry={block.retry} />
        </div>
      )}
      {!block.failed && !block.data && <p className="panel-block__body panel__muted" role="status">{copy.LOADING}</p>}
      {block.data && children(block.data)}
    </section>
  );
}

PanelBlock.propTypes = {
  title: PropTypes.string.isRequired,
  level: PropTypes.oneOf([2, 3]),
  lead: PropTypes.string,
  link: PropTypes.shape({ to: PropTypes.string.isRequired, label: PropTypes.string.isRequired }),
  /** What `useBlock` answers. */
  block: PropTypes.shape({
    data: PropTypes.oneOfType([PropTypes.shape({}), PropTypes.arrayOf(PropTypes.shape({}))]),
    failed: PropTypes.bool,
    retry: PropTypes.func,
  }).isRequired,
  /** What could not be loaded, for the error message. */
  what: PropTypes.string.isRequired,
  children: PropTypes.func.isRequired,
};
