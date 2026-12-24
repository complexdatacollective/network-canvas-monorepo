'use client';

import type { ReactNode } from 'react';

import { isShown } from '@codaco/fresco-ui/navigation/RouteFocus';
import { cx } from '@codaco/fresco-ui/utils/cva';

type SkipLinkProps = Readonly<{
  /** The id of an element that can receive focus. */
  targetId: string;
  className?: string;
  children: ReactNode;
}>;

/** A link that is visible only while it has focus. */
export default function SkipLink({
  targetId,
  className,
  children,
}: SkipLinkProps) {
  return (
    <div className={cx('absolute inset-s-4 top-3 z-10', className)}>
      <a
        href={`#${targetId}`}
        className="focusable font-heading bg-surface text-surface-contrast sr-only rounded-full text-sm font-bold shadow-lg focus:not-sr-only focus:px-4 focus:py-2"
        onClick={(event) => {
          // Following the address would add an entry to the browser's history.
          event.preventDefault();
          // The router keeps pages that were left in the document, hidden.
          [...document.querySelectorAll<HTMLElement>(`[id="${targetId}"]`)]
            .find(isShown)
            ?.focus();
        }}
      >
        {children}
      </a>
    </div>
  );
}
