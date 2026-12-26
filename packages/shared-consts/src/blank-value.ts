/**
 * Whether a stored value means "nothing here": an absent value, or what a
 * control leaves once it has been cleared (`''`, `[]`). They are the same state
 * to the person editing.
 *
 * Narrower than `isUnanswered`, which judges a participant's answer: text of
 * spaces alone has been entered, so it is not blank.
 */
export const isBlankValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);
