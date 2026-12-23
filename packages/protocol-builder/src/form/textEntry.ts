/**
 * The input types that a person types text into, which therefore keep an undo
 * history of their own in the browser.
 */
const TYPED_INPUTS: ReadonlySet<string> = new Set([
  'text',
  'search',
  'number',
  'email',
  'url',
  'tel',
  'password',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
]);

/**
 * The control that `target` belongs to, if a person types text into it: a text
 * box or a rich text editor. Undo and Redo pressed there are that control's
 * own. Read from the attribute, because jsdom does not have
 * `isContentEditable`.
 */
export function textEntryOf(target: EventTarget | null): Element | undefined {
  if (!(target instanceof Element)) return undefined;
  if (target instanceof HTMLInputElement) {
    return TYPED_INPUTS.has(target.type) ? target : undefined;
  }
  if (target instanceof HTMLTextAreaElement) return target;
  // The nearest one decides: a button that an editor draws in its text, such as
  // those in a form field's settings, is in an island that is not edited.
  const nearest = target.closest('[contenteditable]');
  return nearest === null || nearest.getAttribute('contenteditable') === 'false'
    ? undefined
    : nearest;
}
