import type { Variable } from '@codaco/protocol-validation';

/**
 * Bring a value into the domain the codebook declares for its variable, so a
 * validator comparing a form's in-progress value with values the network
 * already holds compares like with like.
 *
 * A number field is an `<input type="number">`, and the string it holds is
 * what the form store validates; the interview turns it into a real number
 * only at submit. Anything persisted for the same variable — an alter added a
 * moment ago, an attribute answered on an earlier stage — is therefore a
 * number, and strict equality calls '12' and 12 different. The reverse also
 * arises: a session saved before submit-time coercion existed, or a roster,
 * can hold the number as a string.
 *
 * An answer to a text variable is compared without the spaces at either
 * end, which the participant cannot see: two answers that look the same are
 * the same answer. A field with the email rule stores its answer without them
 * (`useField`) and a field without the rule keeps them, so an address and
 * the answer that confirms it differ only by those spaces where the
 * participant pasted the same address into both.
 *
 * A value whose type is not known (a form with no codebook to ask) is
 * compared exactly. Such a form confirms a secret, such as a passphrase or a
 * password, which is used as it was typed, spaces and all: a confirmation
 * that differs from it by a space is a different secret.
 *
 * Every other type passes through untouched. Blank and non-numeric strings
 * are returned as they are: `Number('')` is 0, and it is `required`'s
 * business to reject emptiness, not this helper's to invent a value for it.
 */
export default function coerceToVariableType<T>(
  value: T,
  type: Variable['type'] | undefined,
): T | string | number {
  if (typeof value !== 'string') return value;
  if (type === 'text') return value.trim();
  if (type !== 'number') return value;
  const trimmed = value.trim();
  if (trimmed === '') return value;
  const asNumber = Number(trimmed);
  return Number.isNaN(asNumber) ? value : asNumber;
}
