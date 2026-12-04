import { useSyncExternalStore } from 'react';

// The tablet-landscape breakpoint (`--breakpoint-tablet-landscape` in the
// Fresco theme), the width from which the controls along the bottom of the
// window take their full size: the Feedback button keeps its label and the
// action toolbar its usual size, beside each other.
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
 * Below it the action toolbar is drawn smaller, so that its controls fit a
 * tablet held upright, and the Feedback button keeps only its icon and sits
 * above the toolbar.
 */
export const useWideLayout = (): boolean =>
  useSyncExternalStore(subscribe, isWide);
