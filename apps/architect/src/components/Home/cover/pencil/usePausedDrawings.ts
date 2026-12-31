import { useCallback, useState } from 'react';

import { DRAWINGS_PAUSED_KEY } from '~/utils/storageNames';

const readSaved = () => {
  try {
    return window.localStorage.getItem(DRAWINGS_PAUSED_KEY) !== null;
  } catch {
    return false;
  }
};

/**
 * Whether the researcher has paused the pencil that draws on the start screen.
 * The choice is kept for the next visit.
 */
export const usePausedDrawings = () => {
  const [isPaused, setIsPaused] = useState(readSaved);
  const toggle = useCallback(() => {
    setIsPaused((before) => {
      try {
        if (before) window.localStorage.removeItem(DRAWINGS_PAUSED_KEY);
        else window.localStorage.setItem(DRAWINGS_PAUSED_KEY, 'true');
      } catch {
        // The choice still applies until this page is closed.
      }
      return !before;
    });
  }, []);
  return [isPaused, toggle] as const;
};
