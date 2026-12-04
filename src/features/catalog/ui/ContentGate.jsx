import PropTypes from 'prop-types';

import Loader from '../../../components/Loader/Loader';
import { useContent } from '../composition/ContentProvider';

import './css/content-gate.css';

/**
 * Holds a public page back until the academy's content is ready (S11): the
 * house loader while it loads, and a short error with a retry when it cannot be
 * read. The page inside can then read `useContent()` as if it were always there.
 */
export default function ContentGate({ children }) {
  const { status, retry } = useContent();

  if (status === 'loading') {
    return <Loader loaderName="grid" />;
  }
  if (status === 'error') {
    return (
      <main className="content-gate">
        <p className="text-md content-gate__message" role="alert">
          No pudimos cargar el contenido de la academia.
        </p>
        <button type="button" className="text-sm content-gate__button" onClick={retry}>
          Reintentar
        </button>
      </main>
    );
  }
  return children;
}

ContentGate.propTypes = {
  children: PropTypes.node.isRequired,
};
