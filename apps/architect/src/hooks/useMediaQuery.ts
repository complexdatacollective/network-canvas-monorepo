import { useCallback, useSyncExternalStore } from 'react';

const mediaQuery = (query: string) =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia(query)
    : undefined;

/**
 * Whether a media query matches, kept up to date. For a difference between
 * layouts that a component takes as a prop; use Tailwind's variants for
 * everything else.
 *
 * `fallback` is the answer where there is no `matchMedia` (a test document).
 */
export const useMediaQuery = (query: string, fallback = false): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = mediaQuery(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => mediaQuery(query)?.matches ?? fallback,
  );
};
