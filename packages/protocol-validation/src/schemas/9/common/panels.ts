import { z } from 'zod';

import { assetReference } from '../asset-reference.ts';
import { FilterSchema } from '../filters/index.ts';
import { localizedString, nonBlankText } from '../localized-string.ts';
import { protocolObjectId } from '../protocol-object-id.ts';
import { RULE_SITES } from '../rule-sites.ts';
import { ColumnMappingSchema } from './data-file-columns.ts';

export const panelSchema = z
  .strictObject({
    id: protocolObjectId('panel'),
    title: localizedString(
      nonBlankText(),
      { format: 'plain', lines: 'single' },
      {
        dynamicValues: 'stageText',
      },
    ),
    filter: FilterSchema.optional(),
    // Either a manifest asset id or the sentinel naming the interview network
    // itself. `ignoreValues` keeps the sentinel out of the asset usage index.
    dataSource: z.union([
      assetReference({ ignoreValues: ['existing'] }),
      z.literal('existing'),
    ]),
    // For a panel whose nodes come from a data file, and only for one: the
    // columns that are stored on the nodes it adds, and the attribute of the
    // stage's node type that each is stored in.
    columnMapping: ColumnMappingSchema.optional(),
  })
  .superRefine((panel, ctx) => {
    if (panel.dataSource === 'existing' && panel.columnMapping !== undefined) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'This panel shows nodes from the interview network rather than from a data file, so it cannot have a column mapping.',
        path: ['columnMapping'],
      });
    }
    if (panel.dataSource !== 'existing' && panel.columnMapping === undefined) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'This panel shows nodes from a data file, so it needs a column mapping, which says which attribute each column of the file is stored in.',
        path: ['columnMapping'],
      });
    }
  });

export type Panel = z.infer<typeof panelSchema>;

/**
 * A stage's side panels, and everything true of them that reads no further
 * than the stage itself.
 *
 * The check of edge rules (`RULE_SITES`) is here rather than in the
 * whole-protocol refinement because it needs only the stage: a host validating
 * one stage on its own (a stage editor saving the stage it is editing) refuses
 * it at that moment, instead of letting it through until the whole protocol is
 * validated.
 */
export const panelsSchema = z
  .array(panelSchema)
  .optional()
  .superRefine((panels, ctx) => {
    if (!panels || RULE_SITES.panelDataFile.edge) return;

    // The rows of a data file are a flat list, without edges.
    panels.forEach((panel, panelIndex) => {
      if (panel.dataSource === 'existing' || !panel.filter?.rules) return;
      panel.filter.rules.forEach((rule, ruleIndex) => {
        if (rule.type !== 'edge') return;
        ctx.addIssue({
          code: 'custom' as const,
          message:
            'A panel that lists the rows of a data file cannot filter them by their edges. Use rules about node attributes.',
          path: [panelIndex, 'filter', 'rules', ruleIndex, 'type'],
        });
      });
    });
  });
