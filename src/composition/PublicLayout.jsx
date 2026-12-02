/**
 * The public header and footer around the whole app, which an admin page lifts
 * off while it is on screen.
 *
 * The header and footer sit outside the routes, so the guard of the admin area is
 * the only one that knows when an administrator is looking at it: the admin frame
 * calls `useHidePublicChrome` and, for as long as it is mounted, they are not
 * drawn. Anyone the guard turns away never mounts the frame and keeps them.
 */
import PropTypes from 'prop-types';
import {
  createContext, useContext, useLayoutEffect, useState,
} from 'react';

import { Footer, Header } from '../components';

const HideContext = createContext(() => {});

export function useHidePublicChrome() {
  const setHidden = useContext(HideContext);
  // Before paint, so the public header never flashes above the admin layout.
  useLayoutEffect(() => {
    setHidden(true);
    return () => setHidden(false);
  }, [setHidden]);
}

export default function PublicLayout({ children }) {
  const [hidden, setHidden] = useState(false);
  return (
    <HideContext.Provider value={setHidden}>
      {/* The public page measures are set here, so the admin (which hides the
          chrome and drops the class) keeps the tokens it was built with. */}
      <div className={hidden ? 'chrome-hidden' : 'public-site'}>
        {!hidden && <Header />}
        {children}
        {!hidden && <Footer />}
      </div>
    </HideContext.Provider>
  );
}

PublicLayout.propTypes = {
  children: PropTypes.node.isRequired,
};
