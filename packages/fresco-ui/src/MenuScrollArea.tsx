import type { ReactNode } from 'react';

import { ScrollArea } from './ScrollArea';

/**
 * What scrolls in a menu that is taller than the room for it. The menu's
 * surface is the flex column that sets the greatest height, with the `xs`
 * spacing. The region is as wide as the surface, so the scrollbar stands
 * against its edge, and it leaves the surface's padding above and below it, so
 * the rounded corners do not cut into the scrollbar.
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
      className="-mx-4"
      viewportClassName="overscroll-contain px-4 py-0"
    >
      {children}
    </ScrollArea>
  );
}
