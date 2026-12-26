const CONTROLS =
  'input:not([type="hidden"]), select, textarea, button:not(:disabled), [contenteditable="true"]';

const INVALID = '[aria-invalid="true"]';

/**
 * Moves focus to the first control a refused save marked invalid, and says
 * whether there was one.
 *
 * For a form whose refusals are not all filed under a named field, where
 * fresco-ui's `focusFirstError` has no container to look up. A group marked
 * invalid as a whole hands focus to the first part of it that is marked too,
 * such as a field of an option in a list, and otherwise to the first control
 * inside it. A list with nothing in it has no such control, so focus goes to
 * the first one of its field: the button that adds to it.
 */
export function focusFirstInvalidControl(root: ParentNode | null): boolean {
  let marked = root?.querySelector<HTMLElement>(INVALID);
  if (marked === null || marked === undefined) return false;
  for (
    let part = marked.querySelector<HTMLElement>(INVALID);
    part !== null;
    part = marked.querySelector<HTMLElement>(INVALID)
  ) {
    marked = part;
  }
  const control = marked.matches(CONTROLS)
    ? marked
    : (marked.querySelector<HTMLElement>(CONTROLS) ??
      marked
        .closest('[data-field-name]')
        ?.querySelector<HTMLElement>(CONTROLS));
  if (control === null || control === undefined) return false;
  control.focus();
  return true;
}
