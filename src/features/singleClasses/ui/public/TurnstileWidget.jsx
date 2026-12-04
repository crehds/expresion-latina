/**
 * The Cloudflare Turnstile widget (explicit render). It loads Cloudflare's script once, draws the
 * widget in its own box, and hands the token to `onToken` (null when it expires or fails to load).
 * A token works once: change `resetKey` after a send to get a fresh one.
 *
 * The site key is public (`VITE_TURNSTILE_SITE_KEY`); the secret lives in the Edge Function. The
 * CSP allows the script and the iframe of challenges.cloudflare.com (src/shared/security/csp.js).
 */
import PropTypes from 'prop-types';
import { useEffect, useRef } from 'react';

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let loading = null;

// One script element for the whole page, however many widgets come and go.
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve(window.turnstile);
      script.onerror = () => {
        loading = null;
        script.remove();
        reject(new Error('turnstile'));
      };
      document.head.append(script);
    });
  }
  return loading;
}

export default function TurnstileWidget({
  siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY,
  onToken,
  onFailed = undefined,
  resetKey = 0,
  label,
}) {
  const box = useRef(null);
  const widget = useRef(null);
  // The callbacks of Cloudflare outlive a render: they read the latest handlers from here.
  const handlers = useRef({ onToken, onFailed });
  handlers.current = { onToken, onFailed };

  useEffect(() => {
    let gone = false;
    if (!siteKey) {
      handlers.current.onFailed?.();
      return undefined;
    }
    loadTurnstile().then((turnstile) => {
      if (gone) return;
      widget.current = turnstile.render(box.current, {
        sitekey: siteKey,
        theme: 'dark',
        callback: (token) => handlers.current.onToken(token),
        'expired-callback': () => handlers.current.onToken(null),
        'error-callback': () => handlers.current.onToken(null),
      });
    }, () => { if (!gone) handlers.current.onFailed?.(); });
    return () => {
      gone = true;
      if (widget.current !== null) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetKey > 0 && widget.current !== null) window.turnstile?.reset(widget.current);
  }, [resetKey]);

  return <div ref={box} className="single-class__widget" role="group" aria-label={label} />;
}

TurnstileWidget.propTypes = {
  siteKey: PropTypes.string,
  onToken: PropTypes.func.isRequired,
  onFailed: PropTypes.func,
  resetKey: PropTypes.number,
  label: PropTypes.string.isRequired,
};
