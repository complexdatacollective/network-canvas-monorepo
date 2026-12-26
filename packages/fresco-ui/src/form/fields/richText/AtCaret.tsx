'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { usePortalContainer } from '../../../PortalContainer';

/**
 * Draws what `useFollowCaret` keeps beside the caret where popups are drawn,
 * rather than in the editor. It is `position: fixed`, and an ancestor with a
 * transform or a filter (a popover, or a dialog that has been animated) would
 * otherwise be what it is placed against, and could clip it.
 */
export function AtCaret({ children }: Readonly<{ children: ReactNode }>) {
  const container = usePortalContainer();
  const target =
    container ?? (typeof document === 'undefined' ? null : document.body);
  return target === null ? null : createPortal(children, target);
}
