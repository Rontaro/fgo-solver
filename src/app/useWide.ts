import { useEffect, useState } from 'react';

const QUERY = '(min-width: 1024px)';

/** A computer's screen (or a tablet on its side), followed as the window changes. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => matchMedia(QUERY).matches);
  useEffect(() => {
    const m = matchMedia(QUERY), on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}
