// What a researcher can operate in a block's settings, text that is written
// in a rich text field included. Elements that take
// focus only to scroll, or a hidden input that stands behind a switch or a
// checkbox, are not controls.
const CONTROL =
  ':is(input:not([type="hidden"]), select, textarea, button, a[href], [contenteditable="true"]):not([disabled], [aria-hidden="true"])';

/**
 * The first control that a researcher can operate in `container`: where
 * focus goes as a block's settings open.
 */
export const firstSettingsControlIn = (
  container: ParentNode,
): HTMLElement | null =>
  Array.from(container.querySelectorAll<HTMLElement>(CONTROL)).find(
    (control) => control.closest('[aria-hidden="true"], [inert]') === null,
  ) ?? null;
