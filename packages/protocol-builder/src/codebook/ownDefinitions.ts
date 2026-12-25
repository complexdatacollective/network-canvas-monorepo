import { isEqual } from 'es-toolkit';

import { recordOf } from './codebookOwners.ts';

/**
 * The conditions or functions of `draft` that a dialog changed or added since
 * it opened, and those that the codebook no longer has. The rest are left as
 * the codebook has them now: a change made to them elsewhere, such as to a rule
 * of another dynamic attribute, stays.
 */
export const ownDefinitions = (
  draft: unknown,
  opened: unknown,
  stored: unknown,
): Record<string, unknown> => {
  const before = recordOf(opened);
  const now = recordOf(stored);
  return Object.fromEntries(
    Object.entries(recordOf(draft)).filter(
      ([id, definition]) =>
        !Object.hasOwn(now, id) || !isEqual(definition, before[id]),
    ),
  );
};
