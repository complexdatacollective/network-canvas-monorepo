import { z } from 'zod';

import { OrdinalColorReferenceSchema } from '../color-reference.ts';
import { asExclusiveVariants } from '../declared-variants.ts';
import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { entityTypeReference } from '../entity-type-reference.ts';
import { SortOrderSchema } from '../filters/index.ts';
import { localizedString, nonBlankText } from '../localized-string.ts';
import { protocolObjectId } from '../protocol-object-id.ts';

export { OrdinalColorSequence as ordinalColorSequence } from '../color-reference.ts';

export const promptSchema = z.strictObject({
  id: protocolObjectId('prompt'),
  text: localizedString(
    nonBlankText(),
    { format: 'markdown', lines: 'single' },
    {
      dynamicValues: 'prompt',
    },
  ),
});

// Re-parses an already-refined value against a narrowing union so the STATIC
// TYPE becomes the union, without a cast. The preceding superRefine rejects —
// with a targeted, author-facing message — every value the union cannot
// represent, so for values that reach the transform the sub-parse always
// succeeds; its issues are forwarded as a guard against the two drifting.
// (`.pipe(union)` can't express this: our reference brands apply to the
// output side only, so the union's unbranded input type fails pipe's
// constraint against the refined stage's branded output.)
const narrowTo =
  <T extends z.ZodType>(narrowed: T) =>
  (value: unknown, ctx: z.RefinementCtx): z.output<T> => {
    const result = narrowed.safeParse(value);
    if (!result.success) {
      for (const issue of result.error.issues) {
        ctx.addIssue({
          code: 'custom' as const,
          message: issue.message,
          path: issue.path,
        });
      }
      return z.NEVER;
    }
    return result.data;
  };

export type BasePrompt = z.infer<typeof promptSchema>;

// The interview stamps `value` onto the node when it joins the prompt and
// clears it when it leaves, so a non-boolean target would have collected data
// (including encrypted text) overwritten by, then erased with, a plain boolean.
const AdditionalAttributesSchema = z.array(
  z.strictObject({
    id: protocolObjectId('additionalAttribute'),
    variable: entityAttributeReference({
      subject: 'stageSubject',
      requireType: ['boolean'],
      usage: 'unvalidatedAttribute',
    }),
    value: z.boolean(),
  }),
);

export type AdditionalAttributes = z.infer<typeof AdditionalAttributesSchema>;

export const nameGeneratorPromptSchema = promptSchema.extend({
  additionalAttributes: AdditionalAttributesSchema.optional(),
});

// ONE declaration of the highlight variable, shared by the loose shape the
// reference collector reads and by both narrowed union branches, so the two
// cannot disagree about what the site is. Tapping a node writes the attribute,
// but only when `allowHighlighting` is on: a prompt that sets `variable` alone
// merely colours nodes by a value something else recorded, which is a read (see
// `usageRequiresSibling`, and the Canvas's display-only highlight).
const highlightVariableReference = entityAttributeReference({
  subject: 'stageSubject',
  usage: 'unvalidatedAttribute',
  usageRequiresSibling: 'allowHighlighting',
});

const sociogramHighlightVariants = z.union([
  z.strictObject({
    allowHighlighting: z.literal(true),
    variable: highlightVariableReference,
  }),
  z.strictObject({
    allowHighlighting: z.literal(false).optional(),
    variable: highlightVariableReference.optional(),
  }),
]);

// Loose shape + superRefine for the author-facing message, piped into a union
// so the static type proves `variable` exists whenever highlighting is on.
// The union must accept exactly what the refine accepts.
const sociogramHighlightSchema = z
  .strictObject({
    allowHighlighting: z.boolean().optional(),
    variable: highlightVariableReference.optional(),
  })
  .superRefine((highlight, ctx) => {
    if (highlight.allowHighlighting && !highlight.variable) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'A prompt that lets the participant highlight nodes needs an attribute to store the highlight in.',
        path: ['variable'],
      });
    }
  })
  .transform(narrowTo(sociogramHighlightVariants));

// Highlighting is on and names the attribute a tap writes, or it is off. A
// value carrying the members of both is one this schema refuses, so an editor
// writing part of one has to write the whole of it — see `asExclusiveVariants`,
// which is how a walk of the schemas learns what the transform above hides.
asExclusiveVariants(sociogramHighlightSchema, sociogramHighlightVariants);

export const sociogramPromptSchema = promptSchema
  .extend({
    sortOrder: SortOrderSchema.optional(),
    layout: z.strictObject({
      layoutVariable: entityAttributeReference({
        subject: 'stageSubject',
        usage: 'unvalidatedAttribute',
      }),
    }),
    edges: z
      .strictObject({
        display: z.array(entityTypeReference({ entity: 'edge' })).optional(),
        create: entityTypeReference({ entity: 'edge' }).optional(),
      })
      .optional(),
    highlight: sociogramHighlightSchema.optional(),
  })
  .superRefine((prompt, ctx) => {
    if (
      prompt.edges &&
      prompt.edges.create === undefined &&
      (prompt.edges.display === undefined || prompt.edges.display.length === 0)
    ) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'A prompt with edge settings must create edges, show edges, or both.',
        path: ['edges'],
      });
    }
  });

export const dyadCensusPromptSchema = promptSchema.extend({
  createEdge: entityTypeReference({ entity: 'edge' }),
});

export const tieStrengthCensusPromptSchema = promptSchema.extend({
  createEdge: entityTypeReference({ entity: 'edge' }),
  edgeVariable: entityAttributeReference({
    subject: { sibling: 'createEdge', entity: 'edge' },
    requireType: ['ordinal'],
    usage: 'unvalidatedAttribute',
  }),
  negativeLabel: localizedString(
    nonBlankText(),
    { format: 'markdown', lines: 'single' },
    {
      dynamicValues: 'prompt',
    },
  ),
});

export const ordinalBinPromptSchema = promptSchema.extend({
  variable: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
  }),
  bucketSortOrder: SortOrderSchema.optional(),
  binSortOrder: SortOrderSchema.optional(),
  color: OrdinalColorReferenceSchema,
});

const categoricalBinPromptFields = {
  variable: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
  }),
  bucketSortOrder: SortOrderSchema.optional(),
  binSortOrder: SortOrderSchema.optional(),
};

// The attribute that the "other" bin writes.
const otherVariableField = entityAttributeReference({
  subject: 'stageSubject',
  requireType: ['text'],
  usage: 'validatedAttribute',
});
// The question the "other" bin asks about the node just put in it, which is a
// one-field form about that node.
const otherVariablePromptField = localizedString(
  nonBlankText(),
  { format: 'markdown', lines: 'single' },
  { dynamicValues: 'formField' },
);
// The "other" bin's caption, which is not about the node being placed.
const otherOptionLabelField = localizedString(
  nonBlankText(),
  { format: 'markdown', lines: 'single' },
  { dynamicValues: 'stageText' },
);

// Each field is declared once and used on both sides of the pipe, so the
// loose shape that walks of the schema read and the union that it narrows to
// cannot disagree about where a field's text sits.
const categoricalBinPromptVariants = z.union([
  promptSchema.extend({
    ...categoricalBinPromptFields,
    otherVariable: otherVariableField,
    otherVariablePrompt: otherVariablePromptField,
    otherOptionLabel: otherOptionLabelField,
  }),
  promptSchema.extend({
    ...categoricalBinPromptFields,
    otherVariable: z.undefined().optional(),
    otherVariablePrompt: z.undefined().optional(),
    otherOptionLabel: z.undefined().optional(),
  }),
]);

// Loose shape + superRefine for the author-facing messages, piped into a
// union so the static type proves otherOptionLabel and otherVariablePrompt
// exist whenever otherVariable is set. The union must accept exactly what the
// refine accepts, so every state the union cannot represent (the 'other'
// fields partially set, or set to empty strings) is rejected by the refine
// first with a targeted message.
export const categoricalBinPromptSchema = promptSchema
  .extend({
    ...categoricalBinPromptFields,
    otherVariable: otherVariableField.optional(),
    otherVariablePrompt: otherVariablePromptField.optional(),
    otherOptionLabel: otherOptionLabelField.optional(),
  })
  .superRefine((prompt, ctx) => {
    if (prompt.otherVariable === '') {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'The bin for other answers must store its answers in an attribute.',
        path: ['otherVariable'],
      });
      return;
    }
    // The 'other' follow-up dialog renders otherVariablePrompt as its label;
    // without it the dialog shows an empty, asterisk-only label.
    if (prompt.otherVariable && !prompt.otherVariablePrompt) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'The bin for other answers needs a question to ask the participant.',
        path: ['otherVariablePrompt'],
      });
    }
    if (prompt.otherVariable && !prompt.otherOptionLabel) {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'The bin for other answers needs a label.',
        path: ['otherOptionLabel'],
      });
    }
    // The runtime only renders an 'other' bin when otherVariable is set, so
    // otherOptionLabel/otherVariablePrompt without it are silently ignored.
    if (!prompt.otherVariable && prompt.otherOptionLabel !== undefined) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'A prompt without a bin for other answers cannot have a label for that bin.',
        path: ['otherOptionLabel'],
      });
    }
    if (!prompt.otherVariable && prompt.otherVariablePrompt !== undefined) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'A prompt without a bin for other answers cannot have a question for that bin.',
        path: ['otherVariablePrompt'],
      });
    }
  })
  .transform(narrowTo(categoricalBinPromptVariants));

// The ROW is the variant here: a bin prompt that offers an 'other' option
// carries all three of the fields that describe it, and one that does not
// carries none of them. Half of each is a prompt the schema refuses.
asExclusiveVariants(categoricalBinPromptSchema, categoricalBinPromptVariants);

export const oneToManyDyadCensusPromptSchema = promptSchema.extend({
  createEdge: entityTypeReference({ entity: 'edge' }),
  bucketSortOrder: SortOrderSchema.optional(),
  binSortOrder: SortOrderSchema.optional(),
});

export const geospatialPromptSchema = promptSchema.extend({
  variable: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
  }),
});
