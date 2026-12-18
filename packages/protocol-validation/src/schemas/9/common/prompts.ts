import { z } from 'zod';

import { OrdinalColorReferenceSchema } from '../color-reference.ts';
import { asExclusiveVariants } from '../declared-variants.ts';
import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { entityTypeReference } from '../entity-type-reference.ts';
import { SortOrderSchema } from '../filters/index.ts';
import { NodeTypeSortOrderSchema } from '../filters/sort.ts';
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

/**
 * One row of a highlight: the node type it is about and the boolean attribute
 * of that type it shows. `writes` says whether the stage lets the participant
 * set the attribute by tapping a node (a Sociogram prompt's highlight) or only
 * shows it, so a display stays out of the writers that the variable role and
 * exclusive-slot rules compare.
 */
export const highlightAttributeSchema = ({ writes }: { writes: boolean }) =>
  z.strictObject({
    id: protocolObjectId('highlightAttribute'),
    type: entityTypeReference({ entity: 'node' }),
    variable: entityAttributeReference({
      subject: { sibling: 'type', entity: 'node' },
      requireType: ['boolean'],
      ...(writes ? { usage: 'unvalidatedAttribute' as const } : {}),
    }),
  });

// The bucket of unplaced nodes is sorted by the prompt's rules in order; nodes
// that the rules leave tied follow the subject's order of node types.
const sociogramPromptBase = promptSchema.extend({
  sortOrder: NodeTypeSortOrderSchema.optional(),
});

// A Sociogram prompt sets one task. Without `highlight` or `edges.create`
// the participant positions nodes. With `highlight`, tapping a node toggles
// the boolean attribute its type's entry names; with `edges.create`, tapping
// two nodes creates or removes an edge of that type. A prompt cannot do both.
// The participant can also place and move nodes in a highlight or connect
// task unless `allowPositioning` is false.
export const sociogramPromptSchema = sociogramPromptBase
  .extend({
    allowPositioning: z.boolean().optional(),
    highlight: z
      .array(highlightAttributeSchema({ writes: true }))
      .min(1)
      .optional(),
    edges: z
      .strictObject({
        create: entityTypeReference({ entity: 'edge' }).optional(),
        display: z.array(entityTypeReference({ entity: 'edge' })).optional(),
      })
      .optional(),
  })
  .superRefine((prompt, ctx) => {
    if (prompt.highlight !== undefined && prompt.edges?.create !== undefined) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'A prompt can let participants highlight nodes or connect them, but not both.',
        path: ['highlight'],
      });
    }
    if (
      prompt.allowPositioning === false &&
      prompt.highlight === undefined &&
      prompt.edges?.create === undefined
    ) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'A prompt that does not let participants position nodes must let them highlight nodes or connect them.',
        path: ['allowPositioning'],
      });
    }
    if (
      prompt.edges !== undefined &&
      prompt.edges.create === undefined &&
      (prompt.edges.display === undefined || prompt.edges.display.length === 0)
    ) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'The edges setting of a prompt must create edges or list at least one edge type to display. To create and display no edges, remove the edges setting.',
        path: ['edges', 'display'],
      });
    }
  });

// The node types a Dyad Census or Tie Strength Census prompt pairs up. The
// protocol schema refuses a type listed twice, naming it from the codebook.
const censusNodeTypesSchema = z
  .array(entityTypeReference({ entity: 'node' }))
  .min(1);

// A Dyad Census prompt asks about edges of `createEdge` between pairs of
// nodes whose types are among `nodeTypes`. The edge type's allowed
// connections decide which pairs, and in which directions, it asks about.
export const dyadCensusPromptSchema = promptSchema.extend({
  createEdge: entityTypeReference({ entity: 'edge' }),
  nodeTypes: censusNodeTypesSchema,
});

export const tieStrengthCensusPromptSchema = promptSchema.extend({
  createEdge: entityTypeReference({ entity: 'edge' }),
  nodeTypes: censusNodeTypesSchema,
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

// Loose shape + superRefine for the author-facing messages, piped into a
// union so the static type proves otherOptionLabel and otherVariablePrompt
// exist whenever otherVariable is set. The union must accept exactly what the
// refine accepts, so every state the union cannot represent (the 'other'
// fields partially set, or set to empty strings) is rejected by the refine
// first with a targeted message.
export const categoricalBinPromptSchema = promptSchema
  .extend({
    ...categoricalBinPromptFields,
    otherVariable: entityAttributeReference({
      subject: 'stageSubject',
      requireType: ['text'],
      usage: 'validatedAttribute',
    }).optional(),
    // The question the "other" bin asks about the node just put in it, which
    // is a one-field form about that node.
    otherVariablePrompt: localizedString(
      nonBlankText(),
      { format: 'markdown', lines: 'single' },
      {
        dynamicValues: 'formField',
      },
    ).optional(),
    // The "other" bin's caption, which is not about the node being placed.
    otherOptionLabel: localizedString(
      nonBlankText(),
      { format: 'markdown', lines: 'single' },
      {
        dynamicValues: 'stageText',
      },
    ).optional(),
  })
  .superRefine((prompt, ctx) => {
    if (prompt.otherVariable === '') {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'otherVariable must name an attribute.',
        path: ['otherVariable'],
      });
      return;
    }
    // The 'other' follow-up dialog renders otherVariablePrompt as its label;
    // without it the dialog shows an empty, asterisk-only label.
    if (prompt.otherVariable && !prompt.otherVariablePrompt) {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'otherVariablePrompt is required when otherVariable is set.',
        path: ['otherVariablePrompt'],
      });
    }
    if (prompt.otherVariable && !prompt.otherOptionLabel) {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'otherOptionLabel is required when otherVariable is set.',
        path: ['otherOptionLabel'],
      });
    }
    // The runtime only renders an 'other' bin when otherVariable is set, so
    // otherOptionLabel/otherVariablePrompt without it are silently ignored.
    if (!prompt.otherVariable && prompt.otherOptionLabel !== undefined) {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'otherOptionLabel requires otherVariable to be set.',
        path: ['otherOptionLabel'],
      });
    }
    if (!prompt.otherVariable && prompt.otherVariablePrompt !== undefined) {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'otherVariablePrompt requires otherVariable to be set.',
        path: ['otherVariablePrompt'],
      });
    }
  })
  .transform(
    narrowTo(
      z.union([
        promptSchema.extend({
          ...categoricalBinPromptFields,
          otherVariable: entityAttributeReference({
            subject: 'stageSubject',
            requireType: ['text'],
            usage: 'validatedAttribute',
          }),
          otherVariablePrompt: localizedString(
            nonBlankText(),
            { format: 'markdown', lines: 'single' },
            {
              dynamicValues: 'formField',
            },
          ),
          otherOptionLabel: localizedString(
            nonBlankText(),
            { format: 'markdown', lines: 'single' },
            {
              dynamicValues: 'prompt',
            },
          ),
        }),
        promptSchema.extend({
          ...categoricalBinPromptFields,
          otherVariable: z.undefined().optional(),
          otherVariablePrompt: z.undefined().optional(),
          otherOptionLabel: z.undefined().optional(),
        }),
      ]),
    ),
  );

// The ROW is the variant here: a bin prompt that offers an 'other' option
// carries all three of the fields that describe it, and one that does not
// carries none of them. Half of each is a prompt the schema refuses.
asExclusiveVariants(categoricalBinPromptSchema);

// A One-to-Many Dyad Census prompt asks about one connection: edges of
// `createEdge` between a focal node, whose type is one of `focalTypes`, and
// the nodes listed for it, whose types are among `listedTypes`. For a focal
// node of type F, the listed nodes are those of the `listedTypes` that the
// edge type allows opposite F, with the focal node at the `focalRole` end.
export const oneToManyDyadCensusPromptSchema = promptSchema.extend({
  createEdge: entityTypeReference({ entity: 'edge' }),
  // The node types whose nodes take turns as the focal node.
  focalTypes: z.array(entityTypeReference({ entity: 'node' })).min(1),
  // The node types whose nodes the participant selects from.
  listedTypes: z.array(entityTypeReference({ entity: 'node' })).min(1),
  // On a directed edge type, whether every focal node is the target of the
  // edges the prompt asks about. Absent, every focal node is the source. An
  // undirected edge type has no ends, so the protocol refuses the setting on
  // a prompt that creates one.
  focalRole: z.literal('target').optional(),
  // Whether a node that has taken its turn as the focal node is removed from
  // the list on later turns that would ask about the same edge again. Absent,
  // it stays in the list.
  removeAfterConsideration: z.boolean().optional(),
  // Sorts the focal nodes, so its rules are about the focal node types.
  bucketSortOrder: NodeTypeSortOrderSchema.optional(),
  // Sorts the listed nodes, so its rules are about the listed node types.
  binSortOrder: NodeTypeSortOrderSchema.optional(),
});

export const geospatialPromptSchema = promptSchema.extend({
  variable: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'unvalidatedAttribute',
  }),
});
