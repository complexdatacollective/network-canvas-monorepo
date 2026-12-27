import { collectLocalizedStrings } from '@codaco/protocol-validation';

import type { SummaryWordingSite } from '../SummaryText.tsx';

/**
 * How each of a stage's texts is written and the contextual attributes that
 * it can show, by the text's dotted path in the stage. They come from the
 * protocol schema, as the stage editor's and the translation table's do, so
 * the summary shows built-in wording as they show it.
 */
export const stageWordingSites = (
  stage: Readonly<Record<string, unknown>>,
): ReadonlyMap<string, SummaryWordingSite> =>
  new Map(
    collectLocalizedStrings({ stages: [stage] }).flatMap(
      ({ path, format, lines, contextualValues }) =>
        path[0] !== 'stages'
          ? []
          : [
              [
                path.slice(2).join('.'),
                {
                  format,
                  lines,
                  ...(contextualValues !== undefined && { contextualValues }),
                },
              ] as const,
            ],
    ),
  );
