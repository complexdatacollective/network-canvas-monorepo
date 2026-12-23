import type { ReactNode } from 'react';

import { ScrollArea } from './ScrollArea';

/**
 * What scrolls in a menu that is taller than the room for it. The menu's
 * surface is the flex column that sets the greatest height, so the scrollbar
 * stays inside the surface's padding and rounded corners. The items stand
 * where they would without it: the space round them is taken back from the
 * surface's own padding.
 */
export function MenuScrollArea({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <ScrollArea
      // A menu or a listbox may contain only items and groups. Unnamed, so
      // that the menu's name is not said twice.
      role="group"
      // The arrow keys move through the items and bring each into view, so
      // the region is no stop of its own.
      tabIndex={-1}
      className="-mx-2 -my-2"
      viewportClassName="overscroll-contain px-2 py-2"
    >
      {children}
    </ScrollArea>
  );
}
