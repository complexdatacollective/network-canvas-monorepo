import { isEqual } from 'es-toolkit';

import type { TextDefinitions } from '../fields/dynamicText/editorEnvironment.ts';
import { recordOf } from './codebookOwners.ts';

/** What has conditions and functions, read leniently. */
type WithDefinitions = Readonly<{ conditions?: unknown; functions?: unknown }>;

const changedIn = (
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

/**
 * The conditions and functions of `draft` that a dialog changed or added since
 * it opened, and those that the codebook no longer has. The rest are left as
 * the codebook has them now: a change made to them elsewhere, such as to a rule
 * of another dynamic attribute, stays.
 */
export const changedDefinitions = (
  draft: WithDefinitions,
  opened: TextDefinitions,
  stored: WithDefinitions | undefined,
): TextDefinitions => ({
  conditions: changedIn(
    draft.conditions,
    opened.conditions,
    stored?.conditions,
  ),
  functions: changedIn(draft.functions, opened.functions, stored?.functions),
});
