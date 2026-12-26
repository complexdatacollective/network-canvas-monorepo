'use client';

import * as React from 'react';

type MenuItemsContextValue = {
  /** Whether the menu is open, or on its way in. */
  mounted: boolean;
  setMounted: (mounted: boolean) => void;
};

/**
 * What the parts of a menu read from the menu around them, whichever component
 * opened it: a `DropdownMenu` or a `ContextMenu`.
 */
export const MenuItemsContext =
  React.createContext<MenuItemsContextValue | null>(null);

export function useMenuItemsContext() {
  const context = React.useContext(MenuItemsContext);
  if (!context) {
    throw new Error(
      'The parts of a menu must be used within a DropdownMenu or a ContextMenu',
    );
  }
  return context;
}

/**
 * A menu is never taller than the room Base UI reports beside its trigger,
 * and `MenuScrollArea` scrolls the rest, so every item can be reached however
 * long the list.
 */
export const MENU_HEIGHT_CLASS_NAME =
  'flex max-h-(--available-height) flex-col';
