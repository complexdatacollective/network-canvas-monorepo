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
      // A menu or a listbox may contain only items and groups, and what
      // scrolls is neither: its items are the menu's own. The arrow keys move
      // through them and bring each into view, so the region is no stop.
      role="presentation"
      className="-mx-4"
      viewportClassName="overscroll-contain px-4 py-0"
    >
      {children}
    </ScrollArea>
  );
}
