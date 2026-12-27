import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** A menu of the toolbar, by its button's name, and the role of its items. */
const ITEM_ROLES = {
  Insert: 'menuitem',
  List: 'menuitemcheckbox',
  More: 'menuitem',
} as const;

type ToolbarMenu = keyof typeof ITEM_ROLES;

/** Opens one of the toolbar's menus, and gives back the menu. */
export const openToolbarMenu = async (
  user: UserEvent,
  button: ToolbarMenu,
  scope: HTMLElement = document.body,
) => {
  await user.click(within(scope).getByRole('button', { name: button }));
  return screen.findByRole('menu');
};

const menuClosed = () =>
  waitFor(() => {
    if (screen.queryByRole('menu') !== null) {
      throw new Error('The menu is still open.');
    }
  });

/** Opens the Insert menu and picks the item whose name matches `item`. */
export const chooseInsertItem = async (
  user: UserEvent,
  item: RegExp,
  scope?: HTMLElement,
) => {
  const menu = await openToolbarMenu(user, 'Insert', scope);
  await user.click(await within(menu).findByRole('menuitem', { name: item }));
  await menuClosed();
};

/** An item of a menu, with the menu opened; null where its button is off. */
const reachItem = async (user: UserEvent, menu: ToolbarMenu, item: RegExp) => {
  const button = screen.getByRole('button', { name: menu });
  if (button.getAttribute('aria-disabled') === 'true') return null;
  const opened = await openToolbarMenu(user, menu);
  return within(opened).findByRole(ITEM_ROLES[menu], { name: item });
};

const closeMenu = async (user: UserEvent) => {
  if (screen.queryByRole('menu') !== null) await user.keyboard('{Escape}');
  await menuClosed();
};

/** Whether an item of a toolbar menu can be picked now. */
export const menuOffers = async (
  user: UserEvent,
  menu: ToolbarMenu,
  item: RegExp,
) => {
  const found = await reachItem(user, menu, item);
  if (found === null) return false;
  const offers = found.getAttribute('aria-disabled') !== 'true';
  await closeMenu(user);
  return offers;
};

/**
 * Presses an item of a toolbar menu, whether or not it can be picked, and
 * leaves the menu closed.
 */
export const pressMenuItem = async (
  user: UserEvent,
  menu: ToolbarMenu,
  item: RegExp,
) => {
  const found = await reachItem(user, menu, item);
  if (found === null) return;
  await user.click(found);
  await closeMenu(user);
};
