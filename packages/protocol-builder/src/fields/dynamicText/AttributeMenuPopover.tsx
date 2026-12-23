import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import type { RichTextInsertState } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';

import { DROPDOWN_COLLISIONS } from '../popupCollisions.ts';

/**
 * The accessible name of the list inside an Attribute menu: screen-reader
 * text, which stays English.
 */
export const ATTRIBUTE_MENU_LABEL = 'Insert an attribute';

/**
 * The popover of an Attribute menu, with the list (`children`) inside: under
 * the toolbar's Insert button, or at the place in the text where it was asked
 * for (`RichTextInsertState.list`).
 */
export function AttributeMenuPopover({
  insert,
  children,
}: Readonly<{ insert: RichTextInsertState; children: ReactNode }>) {
  const { list, commands } = insert;
  const open = list !== null;
  // It stays where it was opened while it closes.
  const [anchor, setAnchor] = useState(list?.anchor);
  if (list !== null && list.anchor !== anchor) setAnchor(list.anchor);
  // Whether the menu is open now: one that closes as it is opened again does
  // not hand the keyboard back to the text as it finishes closing, which
  // would close the menu now open.
  const openNow = useRef(open);
  useLayoutEffect(() => {
    openNow.current = open;
  });

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next) list?.dismiss();
      }}
    >
      <PopoverContent
        anchor={anchor}
        side="bottom"
        align="start"
        // A dropdown: above or below, never beside, and as tall as the room
        // on that side allows (the list scrolls).
        collisionAvoidance={DROPDOWN_COLLISIONS}
        spacing="none"
        aria-label={ATTRIBUTE_MENU_LABEL}
        // As wide and as tall as its content, within the room on screen; the
        // list scrolls within what is left under the search box.
        className="flex max-h-[min(40rem,var(--available-height))] w-max max-w-[min(36rem,var(--available-width))] min-w-80 flex-col"
        keepsFocus
        // The caret goes back where it was in the text, not to its start.
        finalFocus={() => (openNow.current ? false : commands.returnFocus())}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
