/**
 * Whether `target` is in something that opened over the page that `text` is
 * on, such as a list, a menu or a dialog. A dialog that contains `text` is
 * the page here.
 */
export const isInPopup = (target: Element, text: Element): boolean => {
  const popup = target.closest(
    '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]',
  );
  return popup !== null && !popup.contains(text);
};
