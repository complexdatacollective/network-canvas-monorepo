/**
 * Whether `target` is one of the elements that Base UI puts at the ends of a
 * popup, which send the keyboard on as it reaches them. One can be beside the
 * control that opened the popup.
 */
export const isFocusGuard = (target: Element): boolean =>
  target.closest('[data-base-ui-focus-guard]') !== null;

/**
 * Whether `target` is in something that opened over the page that `text` is
 * on, such as a list, a menu or a dialog, or is part of how it is drawn: the
 * backdrop of a dialog, and the guards that the keyboard passes as it goes
 * round it. A dialog that contains `text` is the page here.
 */
export const isInPopup = (target: Element, text: Element): boolean => {
  if (isFocusGuard(target)) return true;
  const portal = target.closest('[data-base-ui-portal]');
  if (portal !== null && !portal.contains(text)) return true;
  const popup = target.closest(
    '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]',
  );
  return popup !== null && !popup.contains(text);
};
