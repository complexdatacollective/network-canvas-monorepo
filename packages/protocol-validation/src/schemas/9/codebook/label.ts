import type { z } from 'zod';

import {
  heldTranslations,
  localizedString,
  type LocalizedString,
  nonBlankText,
} from '../localized-string.ts';

/**
 * The schema of a node type's Label: one line of markdown (bold and italics;
 * emoji are ordinary characters), in each language, that may show what the
 * node type's text can show (the `codebookDefinition` site) and contain
 * conditional text. Which values it shows is checked against its node type
 * (`findDynamicValueProblems`).
 */
export const CodebookTextSchema = localizedString(
  nonBlankText(),
  { format: 'markdown', lines: 'single' },
  { dynamicValues: 'codebookDefinition' },
);

/**
 * A node type's Label, which labels each of its nodes wherever one is shown
 * during the interview. It is a translatable string of the node type, not an
 * attribute: no rule, function or dynamic attribute reads it. It starts as
 * Network Canvas's starting Label (`withDefaultNodeLabel`, see
 * `default-node-label.ts`) and cannot be removed. Text names it as
 * `<role>_label` (`dynamicValueNameFor`).
 */
export type Label = z.infer<typeof CodebookTextSchema>;

/** The text of a node type's Label in each language, read leniently. */
export const codebookTextOf = (label: unknown): LocalizedString =>
  heldTranslations(label);
