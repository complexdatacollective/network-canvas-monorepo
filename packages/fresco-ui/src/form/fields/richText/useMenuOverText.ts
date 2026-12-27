'use client';

import { useRef, useState } from 'react';

/**
 * What every menu of the toolbar shares: it is closed with the field, and an
 * item picked from it (`pick`) leaves the keyboard where the item put it, in
 * the text, rather than returning it to the menu's button as the menu closes.
 */
export function useMenuOverText(unavailable: boolean) {
  const [open, setOpen] = useState(false);
  const picked = useRef(false);
  return {
    // A menu left open over a field that cannot be edited would go on
    // offering to change it.
    open: open && !unavailable,
    onOpenChange: setOpen,
    /**
     * Does what an item says. An item that finds it can do nothing returns
     * false, and the menu then returns the keyboard to its button.
     */
    pick: (act: () => boolean | void) => {
      picked.current = true;
      if (act() === false) picked.current = false;
    },
    finalFocus: () => {
      const wasPicked = picked.current;
      picked.current = false;
      // Nor back from the text, where it was put while the menu was closing.
      const inText =
        document.activeElement instanceof HTMLElement &&
        document.activeElement.isContentEditable;
      return !wasPicked && !inText;
    },
  };
}

/** How each menu of the toolbar is placed under its button. */
export const TOOLBAR_MENU_PLACE = {
  align: 'start',
  showArrow: false,
  sideOffset: 4,
} as const;
