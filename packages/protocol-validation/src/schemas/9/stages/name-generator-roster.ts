import { z } from 'zod';

import { withUniqueObjectIds } from '../../../utils/protocolObjectIds.ts';
import { assetReference } from '../asset-reference.ts';
import { ColumnMappingSchema } from '../common/data-file-columns.ts';
import {
  NodeStageSubjectSchema,
  nameGeneratorPromptSchema,
} from '../common/index.ts';
import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { RosterSortOrderSchema } from '../filters/index.ts';
import {
  localizedMessage,
  localizedString,
  nonBlankText,
} from '../localized-string.ts';
import { protocolObjectId } from '../protocol-object-id.ts';
import { SUBJECT_ARGUMENTS } from '../stage-wording/subject.ts';
import { baseStageSchema } from './base.ts';
import {
  MAX_NODES_ARGUMENTS,
  MIN_NODES_ARGUMENTS,
  nameGeneratorBehavioursSchema,
} from './name-generator.ts';

/**
 * An attribute of the stage's node type that the roster's cards show, or
 * that participants can sort or search the roster by. It is an attribute
 * that a column of the data file is mapped to (`columnMapping`), which
 * `findColumnMappingProblems` checks.
 */
const rosterAttributeReference = () =>
  entityAttributeReference({ subject: 'stageSubject' });

/**
 * The roster's own words (`stage-wording/name-generator-roster.ts`). The
 * roster always loads its data, so it always shows its all-added notice; it
 * shows a limit notice only while the limit is on. A stage that omits one
 * shows Network Canvas's wording.
 */
const rosterWording = {
  minNodesNotice: localizedMessage(nonBlankText(), {
    arguments: MIN_NODES_ARGUMENTS,
  }).optional(),
  maxNodesNotice: localizedMessage(nonBlankText(), {
    arguments: MAX_NODES_ARGUMENTS,
  }).optional(),
  allAddedNotice: localizedMessage(nonBlankText(), {
    arguments: SUBJECT_ARGUMENTS,
  }).optional(),
};

export const nameGeneratorRosterStage = withUniqueObjectIds(
  baseStageSchema.extend({
    type: z.literal('NameGeneratorRoster'),
    subject: NodeStageSubjectSchema,
    dataSource: assetReference(),
    // The columns of the data file that are stored on the nodes it creates,
    // and the attribute of the stage's node type that each is stored in.
    columnMapping: ColumnMappingSchema,
    // The heading above the people the participant can add. The roster IS the
    // panel, so it is named for what it heads rather than as the stage's title.
    panelTitle: localizedString(
      nonBlankText(),
      { format: 'plain', lines: 'single' },
      {
        dynamicValues: 'stageText',
      },
    ).optional(),
    cardOptions: z
      .strictObject({
        additionalProperties: z
          .array(
            z.strictObject({
              id: protocolObjectId('rosterCardProperty'),
              label: localizedString(nonBlankText(), {
                format: 'plain',
                lines: 'single',
              }),
              variable: rosterAttributeReference(),
            }),
          )
          .optional(),
      })
      .optional(),
    sortOptions: z
      .strictObject({
        sortOrder: RosterSortOrderSchema.optional(),
        sortableProperties: z
          .array(
            z.strictObject({
              id: protocolObjectId('rosterSortableProperty'),
              label: localizedString(nonBlankText(), {
                format: 'plain',
                lines: 'single',
              }),
              variable: rosterAttributeReference(),
            }),
          )
          .optional(),
      })
      .optional(),
    searchOptions: z
      .strictObject({
        fuzziness: z.number(),
        matchProperties: z.array(rosterAttributeReference()).min(1),
      })
      .optional(),
    prompts: z.array(nameGeneratorPromptSchema).min(1),
    behaviours: nameGeneratorBehavioursSchema,
    ...rosterWording,
  }),
);
