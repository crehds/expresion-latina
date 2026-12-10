import { useEffect, useState } from 'react';

// The rentals pages' one breakpoint: from 900px up they show the desktop layout.
const WIDE = '(min-width: 900px)';

// Without matchMedia (or when it answers nothing) the narrow layout shows: it works at any width.
export default function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia?.(WIDE)?.matches ?? false);
  useEffect(() => {
    const query = window.matchMedia?.(WIDE);
    if (!query?.addEventListener) return undefined;
    const follow = (event) => setWide(event.matches);
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, []);
  return wide;
}
