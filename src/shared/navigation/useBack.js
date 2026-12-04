import { useLocation } from 'react-router-dom';

import { safePath } from './safePath';

/**
 * Where a detail page's back link goes: the page the user came from when the
 * link into it passed `state: { back: { to, label } }`, else `fallback`.
 */
export default function useBack(fallback) {
  const back = useLocation().state?.back;
  if (back && typeof back.label === 'string' && back.label
    && safePath(back.to, null)) {
    return { to: back.to, label: back.label };
  }
  return fallback;
}
