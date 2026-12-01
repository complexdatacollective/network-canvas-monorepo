import { z } from 'zod';

import { entityAttributeReference } from '../entity-attribute-reference.ts';

type Path = (string | number)[];

type ColumnMappingProblem = { path: Path; message: string };

type ColumnMappingEntry = Readonly<{ column: string; variable: string }>;

/**
 * Which columns of a data file a stage keeps, and the attribute of the stage's
 * node type that each one is stored in when a node is created from the file.
 * A column with no entry is not stored.
 *
 * `column` is a heading exactly as `readDataFileColumns` returns it.
 * `variable` resolves through the stage's subject, so the mapping is for the
 * stage's current node type: no type is stored, and changing the stage's node
 * type discards the mapping with the rest of what named the old type's
 * attributes.
 *
 * A heading such as `<name>_x` or `<name>_<option>` is an ordinary heading:
 * a column maps to one attribute, never to part of one.
 */
const ColumnMappingEntrySchema = z.strictObject({
  column: z.string().min(1),
  variable: entityAttributeReference({ subject: 'stageSubject' }),
});

/**
 * What is wrong with a mapping on its own: a column mapped more than once, or
 * an attribute that more than one column is mapped to. Either way, one value
 * of a row would overwrite another when a node is created.
 */
const columnMappingIssues = (
  mapping: readonly ColumnMappingEntry[],
): ColumnMappingProblem[] => {
  const problems: ColumnMappingProblem[] = [];
  const firstColumnByHeading = new Map<string, number>();
  const firstColumnByVariable = new Map<string, string>();

  mapping.forEach(({ column, variable }, index) => {
    if (firstColumnByHeading.has(column)) {
      problems.push({
        path: [index, 'column'],
        message: `The column "${column}" is mapped more than once. Map each column to one attribute only.`,
      });
    } else {
      firstColumnByHeading.set(column, index);
    }

    const earlier = firstColumnByVariable.get(variable);
    if (earlier !== undefined && earlier !== column) {
      problems.push({
        path: [index, 'variable'],
        message: `The columns "${earlier}" and "${column}" are mapped to the same attribute. Map only one column to each attribute.`,
      });
    } else if (earlier === undefined) {
      firstColumnByVariable.set(variable, column);
    }
  });

  return problems;
};

/**
 * A stage's column mapping. It is required on a Name Generator Roster stage
 * and on a panel whose nodes come from a data file, because a stage that shows
 * nodes from a data file stores none of the file's columns without one.
 */
export const ColumnMappingSchema = z
  .array(ColumnMappingEntrySchema, {
    error: (issue) =>
      issue.input === undefined
        ? 'This stage shows nodes from a data file, so it needs a column mapping, which says which attribute each column of the file is stored in.'
        : undefined,
  })
  .superRefine((mapping, ctx) => {
    for (const problem of columnMappingIssues(mapping)) {
      ctx.addIssue({ code: 'custom' as const, ...problem });
    }
  });

export type ColumnMapping = z.infer<typeof ColumnMappingSchema>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const ownRecord = (
  record: Record<string, unknown> | undefined,
  key: string,
): Record<string, unknown> | undefined => {
  if (!record || !Object.hasOwn(record, key)) return undefined;
  const value = record[key];
  return isRecord(value) ? value : undefined;
};

const entriesOf = (value: unknown): ColumnMappingEntry[] =>
  Array.isArray(value)
    ? value.flatMap((entry: unknown) =>
        isRecord(entry) &&
        typeof entry.column === 'string' &&
        typeof entry.variable === 'string'
          ? [{ column: entry.column, variable: entry.variable }]
          : [],
      )
    : [];

const variablesOfStageSubject = (
  codebook: unknown,
  stage: Record<string, unknown>,
): Record<string, unknown> | undefined => {
  const subject = stage.subject;
  if (
    !isRecord(subject) ||
    subject.entity !== 'node' ||
    typeof subject.type !== 'string'
  ) {
    return undefined;
  }
  const nodeTypes = isRecord(codebook)
    ? ownRecord(codebook, 'node')
    : undefined;
  return ownRecord(ownRecord(nodeTypes, subject.type), 'variables');
};

const nameOf = (
  variables: Record<string, unknown> | undefined,
  variableId: string,
): string => {
  const name = ownRecord(variables, variableId)?.name;
  return typeof name === 'string' ? name : variableId;
};

/**
 * A data file is stored in the protocol as it was imported, unencrypted, so
 * none of its columns can be stored in an encrypted attribute.
 *
 * An attribute that does not exist is not reported here: the mapping's
 * `variable` is an existence-checked reference, so reference validation
 * reports it.
 */
const findEncryptedTargets = (
  mapping: readonly ColumnMappingEntry[],
  variables: Record<string, unknown> | undefined,
  path: Path,
): ColumnMappingProblem[] =>
  mapping.flatMap(({ column, variable }, index) =>
    ownRecord(variables, variable)?.encrypted === true
      ? [
          {
            path: [...path, index, 'variable'],
            message: `The column "${column}" is mapped to the encrypted attribute "${nameOf(variables, variable)}". The data file is stored in the protocol without encryption, so its columns cannot be mapped to encrypted attributes. Choose an attribute that is not encrypted.`,
          },
        ]
      : [],
  );

/** How each roster setting that names an attribute is described. */
const ROSTER_SETTING_DESCRIPTIONS = {
  card: 'The roster cards show',
  sortable: 'Participants can sort the roster by',
  sortOrder: 'The roster is sorted by',
  search: 'Participants can search the roster by',
} as const;

type RosterSetting = keyof typeof ROSTER_SETTING_DESCRIPTIONS;

type RosterSettingVariable = {
  setting: RosterSetting;
  variable: string;
  path: Path;
};

/**
 * Every attribute that a roster's card, sort and search settings name, with
 * where it is named. `key` is the field of each item that names it; a search
 * setting's items are the attributes themselves.
 */
const rosterSettingVariables = (
  stage: Record<string, unknown>,
): RosterSettingVariable[] => {
  const optionsOf = (key: string) => {
    const options = stage[key];
    return isRecord(options) ? options : undefined;
  };
  const sites: {
    setting: RosterSetting;
    options: string;
    list: string;
    key?: string;
  }[] = [
    {
      setting: 'card',
      options: 'cardOptions',
      list: 'additionalProperties',
      key: 'variable',
    },
    {
      setting: 'sortable',
      options: 'sortOptions',
      list: 'sortableProperties',
      key: 'variable',
    },
    {
      setting: 'sortOrder',
      options: 'sortOptions',
      list: 'sortOrder',
      key: 'property',
    },
    { setting: 'search', options: 'searchOptions', list: 'matchProperties' },
  ];

  return sites.flatMap(({ setting, options, list, key }) => {
    const items = optionsOf(options)?.[list];
    if (!Array.isArray(items)) return [];
    return items.flatMap((item: unknown, index): RosterSettingVariable[] => {
      const variable =
        key === undefined ? item : isRecord(item) ? item[key] : undefined;
      if (typeof variable !== 'string') return [];
      const path: Path =
        key === undefined
          ? [options, list, index]
          : [options, list, index, key];
      return [{ setting, variable, path }];
    });
  });
};

/**
 * What is wrong with the column mappings of a protocol, as far as it needs the
 * codebook to tell: a column mapped to an encrypted attribute, and, on a roster
 * stage, a card, sort or search setting that names an attribute that no
 * column is mapped to. Such an attribute is never stored on the roster's
 * nodes, so the setting would have nothing to show.
 *
 * A roster without a mapping is refused by its schema, so its settings are
 * not checked here as well. A setting that names an attribute that does not
 * exist is not reported here either: each setting is an existence-checked
 * reference, so reference validation reports it.
 *
 * Reads the protocol defensively, so a document that fails its schema still
 * gets the problems this can find.
 */
export const findColumnMappingProblems = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
): ColumnMappingProblem[] => {
  const problems: ColumnMappingProblem[] = [];

  protocol.stages.forEach((stage, stageIndex) => {
    if (!isRecord(stage)) return;
    const variables = variablesOfStageSubject(protocol.codebook, stage);
    const stagePath: Path = ['stages', stageIndex];

    if (Array.isArray(stage.columnMapping)) {
      const mapping = entriesOf(stage.columnMapping);
      problems.push(
        ...findEncryptedTargets(mapping, variables, [
          ...stagePath,
          'columnMapping',
        ]),
      );

      if (stage.type === 'NameGeneratorRoster') {
        const mapped = new Set(mapping.map(({ variable }) => variable));
        for (const { setting, variable, path } of rosterSettingVariables(
          stage,
        )) {
          // A value that is not an attribute (one that does not exist, or the
          // nomination order) is left to reference validation.
          if (
            ownRecord(variables, variable) === undefined ||
            mapped.has(variable)
          ) {
            continue;
          }
          problems.push({
            path: [...stagePath, ...path],
            message: `${ROSTER_SETTING_DESCRIPTIONS[setting]} the attribute "${nameOf(variables, variable)}", but no column of the data file is mapped to it. Map a column to this attribute, or choose another attribute.`,
          });
        }
      }
    }

    if (Array.isArray(stage.panels)) {
      stage.panels.forEach((panel: unknown, panelIndex) => {
        if (!isRecord(panel) || !Array.isArray(panel.columnMapping)) return;
        problems.push(
          ...findEncryptedTargets(entriesOf(panel.columnMapping), variables, [
            ...stagePath,
            'panels',
            panelIndex,
            'columnMapping',
          ]),
        );
      });
    }
  });

  return problems;
};
