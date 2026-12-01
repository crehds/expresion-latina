/**
 * The loading, error and empty blocks of an admin page (odd/tasks/admin-shell-rentals-ux S8).
 * `kind`: 'loading' | 'error' | 'empty'; `message`: the page's own text;
 * `onRetry` (error): the retry; `action` (empty): the page's create button.
 */
import PropTypes from 'prop-types';

import { Button } from '../../../components';
import * as copy from './rentalsAdminCopy';

import './css/page-state.css';

const PLACEHOLDER_ROWS = [0, 1, 2, 3];

export default function PageState({
  kind, message, onRetry = undefined, action = undefined,
}) {
  if (kind === 'loading') {
    return (
      <>
        <p className="page-state__status text-md" role="status">{message}</p>
        <div className="page-state__rows" aria-hidden="true">
          {PLACEHOLDER_ROWS.map((row) => (
            <div className="page-state__row" key={row}>
              <span className="page-state__bar" />
              <span className="page-state__bar" />
              <span className="page-state__bar" />
            </div>
          ))}
        </div>
      </>
    );
  }
  if (kind === 'error') {
    return (
      <div className="page-state" role="alert">
        <p className="text-md">{message}</p>
        <Button onClick={onRetry}>{copy.RETRY}</Button>
      </div>
    );
  }
  return (
    <div className="page-state">
      <p className="text-md">{message}</p>
      {action}
    </div>
  );
}

PageState.propTypes = {
  kind: PropTypes.oneOf(['loading', 'error', 'empty']).isRequired,
  message: PropTypes.string.isRequired,
  onRetry: PropTypes.func,
  action: PropTypes.node,
};
