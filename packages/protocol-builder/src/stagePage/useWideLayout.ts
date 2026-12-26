import { useSyncExternalStore } from 'react';

// The tablet-landscape breakpoint (`--breakpoint-tablet-landscape` in the
// Fresco theme), the width from which the controls along the bottom of the
// window take their full size.
const WIDE_QUERY = '(min-width: 1024px)';

const wideQuery = () =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia(WIDE_QUERY)
    : undefined;

const subscribe = (onChange: () => void) => {
  const query = wideQuery();
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
};

// Where there is no `matchMedia` (a test document), the layout is the wide one.
const isWide = () => wideQuery()?.matches ?? true;

/**
 * Whether the window is at least as wide as the tablet-landscape breakpoint.
 * Below it the toolbars along the foot of the window are drawn smaller, so that
 * their controls fit a tablet held upright.
 */
export const useWideLayout = (): boolean =>
  useSyncExternalStore(subscribe, isWide);
