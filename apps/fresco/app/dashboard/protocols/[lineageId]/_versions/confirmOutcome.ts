import type { Outcome } from '~/lib/protocol-editing/viewModels';

/**
 * A dialog that confirms an action stays open when the action throws. These two
 * carry the sentence of a failed outcome into the dialog.
 */
export const succeed = <T>({ data, error }: Outcome<T>): T => {
  if (error !== null) throw new Error(error);
  return data;
};

export const sentenceOf = (error: unknown): string | null =>
  error instanceof Error ? error.message : null;
