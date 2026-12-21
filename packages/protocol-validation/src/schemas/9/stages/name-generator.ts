import { z } from 'zod';

import { withUniqueObjectIds } from '../../../utils/protocolObjectIds.ts';
import {
  FormSchema,
  nameGeneratorPromptSchema,
  panelsSchema,
} from '../common/index.ts';
import { nodeStageSubjectFor } from '../common/subjects.ts';
import { contextualBinding, EVERY_VERSION } from '../contextual-values.ts';
import { builtInStageWording } from '../localized-string.ts';
import { NODE_TYPE_BINDING } from '../stage-wording/subject.ts';
import { baseStageSchema } from './base.ts';

// Shared by NameGenerator and NameGeneratorQuickAdd: a node-count window must be
// satisfiable (maxNodes >= minNodes), allow at least one node (maxNodes >= 1),
// and never demand a negative minimum.
export const nameGeneratorBehavioursSchema = z
  .strictObject({
    minNodes: z.number().int().min(0).optional(),
    maxNodes: z.number().int().min(1).optional(),
  })
  .superRefine((behaviours, ctx) => {
    if (
      behaviours.minNodes !== undefined &&
      behaviours.maxNodes !== undefined &&
      behaviours.maxNodes < behaviours.minNodes
    ) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'The maximum number of nodes cannot be smaller than the minimum number.',
        path: ['maxNodes'],
      });
    }
  })
  .optional();

/**
 * What a minimum's notice may show: how many nodes are needed, which every
 * version must show, and the name of the stage's node type.
 */
export const MIN_NODES_BINDING = contextualBinding({
  count: { value: 'minimumNodes', required: EVERY_VERSION },
  ...NODE_TYPE_BINDING,
});

/**
 * What a maximum's notice may show: the most nodes the stage takes, and the
 * name of its node type.
 */
export const MAX_NODES_BINDING = contextualBinding({
  count: { value: 'maximumNodes' },
  ...NODE_TYPE_BINDING,
});

/**
 * The words a name generator shows about its limits,
 * which Network Canvas supplies (`stage-wording/name-generator.ts`). Each is
 * shown only in some configurations; a stage that omits one shows Network
 * Canvas's wording.
 */
export const nameGeneratorWording = {
  minNodesNotice: builtInStageWording(MIN_NODES_BINDING),
  maxNodesNotice: builtInStageWording(MAX_NODES_BINDING),
};

export const nameGeneratorStage = withUniqueObjectIds(
  baseStageSchema.extend({
    type: z.literal('NameGenerator'),
    form: FormSchema,
    subject: nodeStageSubjectFor('NameGenerator'),
    panels: panelsSchema,
    prompts: z.array(nameGeneratorPromptSchema).min(1),
    behaviours: nameGeneratorBehavioursSchema,
    ...nameGeneratorWording,
  }),
);
