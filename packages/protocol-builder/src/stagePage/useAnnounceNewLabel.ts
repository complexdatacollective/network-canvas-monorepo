import { type FocusEvent, useCallback, useEffect, useRef } from 'react';

import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';

type FocusProps = Readonly<{
  onFocus: (event: FocusEvent<HTMLElement>) => void;
}>;

/**
 * Announces the new `label` of a button that has focus when its label changes,
 * because not every screen reader reads the new name of a focused button. The
 * button takes the props that this returns.
 *
 * It has a live region of its own, so that it does not replace what is
 * announced about the change that caused it, such as "Change undone."
 */
export const useAnnounceNewLabel = (label: string): FocusProps => {
  const { announce } = useAccessibilityAnnouncements();
  const known = useRef(label);
  const lastFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (known.current === label) return;
    known.current = label;
    const button = lastFocused.current;
    if (button !== null && button === document.activeElement) {
      announce(label, button);
    }
  }, [announce, label]);

  const onFocus = useCallback((event: FocusEvent<HTMLElement>) => {
    lastFocused.current = event.currentTarget;
  }, []);
  return { onFocus };
};
