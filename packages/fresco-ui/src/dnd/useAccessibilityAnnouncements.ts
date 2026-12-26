'use client';

import { useCallback, useEffect, useRef } from 'react';

import { isRightToLeft } from '../utils/horizontalOverflow';

/**
 * Custom hook for managing accessibility announcements in drag and drop operations.
 * Creates and manages an ARIA live region that is properly cleaned up with React's lifecycle.
 */
export function useAccessibilityAnnouncements() {
  const liveRegionRef = useRef<HTMLElement | null>(null);
  const timeoutRef = useRef<number | null>(null);

  // Create the live region on mount
  useEffect(() => {
    if (!liveRegionRef.current) {
      const liveRegion = document.createElement('div');
      liveRegion.setAttribute('role', 'status');
      liveRegion.setAttribute('aria-live', 'polite');
      liveRegion.setAttribute('aria-atomic', 'true');
      // The region lives in document.body, outside any locale subtree.
      liveRegion.setAttribute('lang', 'en');
      liveRegion.setAttribute('dir', 'ltr');

      // Visually hidden but accessible to screen readers
      liveRegion.style.position = 'absolute';
      liveRegion.style.width = '1px';
      liveRegion.style.height = '1px';
      liveRegion.style.padding = '0';
      liveRegion.style.margin = '-1px';
      liveRegion.style.overflow = 'hidden';
      liveRegion.style.clipPath = 'inset(0)';
      liveRegion.style.whiteSpace = 'nowrap';
      liveRegion.style.border = '0';

      document.body.appendChild(liveRegion);
      liveRegionRef.current = liveRegion;
    }

    // Cleanup on unmount
    return () => {
      if (liveRegionRef.current?.parentNode) {
        liveRegionRef.current.parentNode.removeChild(liveRegionRef.current);
        liveRegionRef.current = null;
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  /**
   * Announces `message`, which is English unless `languageOf` names an element
   * whose language and direction it is written in.
   */
  const announce = useCallback(
    (message: string, languageOf?: Element): void => {
      const region = liveRegionRef.current;
      if (!region) return;

      region.lang =
        languageOf === undefined
          ? 'en'
          : (languageOf.closest('[lang]')?.getAttribute('lang') ?? '');
      region.dir =
        languageOf !== undefined && isRightToLeft(languageOf) ? 'rtl' : 'ltr';

      // Clear any existing timeout
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      region.textContent = message;

      // Clear after announcement to allow repeated announcements of the same message
      timeoutRef.current = window.setTimeout(() => {
        if (region.textContent === message) {
          region.textContent = '';
        }
        timeoutRef.current = null;
      }, 1000);
    },
    [],
  );

  return { announce };
}

// Keyboard navigation helpers (kept as pure functions).
export function getDropTargetDescription(
  index: number,
  total: number,
  targetName?: string,
): string {
  const description = `Drop target ${index + 1} of ${total}`;
  return targetName ? `${description}: ${targetName}` : description;
}

export function getKeyboardDragAnnouncement(
  action: 'start' | 'navigate' | 'drop' | 'cancel',
  details?: string,
): string {
  switch (action) {
    case 'start':
      return `Started dragging. ${details ?? ''} Use arrow keys to navigate between drop targets. Press Space or Enter to drop. Press Escape to cancel.`;
    case 'navigate':
      return details ?? 'Navigated to drop target';
    case 'drop':
      return `Dropped item. ${details ?? ''}`;
    case 'cancel':
      return 'Drag cancelled';
    default:
      return '';
  }
}
