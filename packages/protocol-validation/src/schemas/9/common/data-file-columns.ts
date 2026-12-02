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
 * One column mapping of a stage: the stage's own, which a roster stage has, or
 * that of one of its side panels that lists a data file.
 */
type DataFileColumnMapping = Readonly<{
  /** Where the mapping is, counted from the stage. */
  path: Path;
  /**
   * The node type whose attributes the columns are stored in: the stage's
   * subject, or `undefined` when the stage has none.
   */
  nodeType: string | undefined;
  entries: readonly ColumnMappingEntry[];
  /** The side panel whose mapping this is, or `undefined` for the stage's own. */
  panel?: Readonly<{ index: number; value: Record<string, unknown> }>;
}>;

/**
 * Every column mapping of a stage, each with the node type that its columns
 * are stored in. Both the protocol schema and an editor that changes an
 * attribute read the mappings through this, so they agree about which
 * attributes a data file's columns are stored in.
 *
 * Reads the stage defensively, so a stage that fails its schema still gives
 * the mappings that it has.
 */
const stageColumnMappings = (stage: unknown): DataFileColumnMapping[] => {
  if (!isRecord(stage)) return [];
  const subject = stage.subject;
  const nodeType =
    isRecord(subject) &&
    subject.entity === 'node' &&
    typeof subject.type === 'string'
      ? subject.type
      : undefined;
  const mappings: DataFileColumnMapping[] = [];
  if (Array.isArray(stage.columnMapping)) {
    mappings.push({
      path: ['columnMapping'],
      nodeType,
      entries: entriesOf(stage.columnMapping),
    });
  }
  if (Array.isArray(stage.panels)) {
    stage.panels.forEach((panel: unknown, index) => {
      if (!isRecord(panel) || !Array.isArray(panel.columnMapping)) return;
      mappings.push({
        path: ['panels', index, 'columnMapping'],
        nodeType,
        entries: entriesOf(panel.columnMapping),
        panel: { index, value: panel },
      });
    });
  }
  return mappings;
};

/**
 * Whether a column of a data file that `stage` reads is stored in the
 * attribute `variableId` of the node type `nodeType`.
 */
export const stageMapsColumnTo = (
  stage: unknown,
  nodeType: string,
  variableId: string,
): boolean =>
  stageColumnMappings(stage).some(
    (mapping) =>
      mapping.nodeType === nodeType &&
      mapping.entries.some(({ variable }) => variable === variableId),
  );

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

/**
 * The rules of a side panel's filter that name an attribute of the stage's
 * node type to which no column of the panel's data file is mapped. The
 * panel's rows carry only the mapped attributes, so such a rule never
 * matches a row.
 *
 * A rule that names an attribute that does not exist is left to reference
 * validation, and a rule about another entity type to the schema.
 */
const findUnmappedFilterRules = (
  panel: Record<string, unknown>,
  mapping: readonly ColumnMappingEntry[],
  nodeType: string | undefined,
  variables: Record<string, unknown> | undefined,
  path: Path,
): ColumnMappingProblem[] => {
  const filter = panel.filter;
  const rules = isRecord(filter) ? filter.rules : undefined;
  if (nodeType === undefined || !Array.isArray(rules)) return [];
  const mapped = new Set(mapping.map(({ variable }) => variable));
  return rules.flatMap((rule: unknown, index): ColumnMappingProblem[] => {
    if (!isRecord(rule) || rule.type !== 'node') return [];
    const options = rule.options;
    if (!isRecord(options) || options.type !== nodeType) return [];
    const { attribute } = options;
    if (
      typeof attribute !== 'string' ||
      ownRecord(variables, attribute) === undefined ||
      mapped.has(attribute)
    ) {
      return [];
    }
    return [
      {
        path: [...path, 'filter', 'rules', index, 'options', 'attribute'],
        message: `The panel filter has a rule about the attribute "${nameOf(variables, attribute)}", but no column of the data file is mapped to it. Map a column to this attribute, or choose another attribute.`,
      },
    ];
  });
};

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
 * codebook to tell: a column mapped to an encrypted attribute, and a setting
 * that reads the rows of a data file but names an attribute that no column is
 * mapped to: on a roster stage, a card, sort or search setting, and on a side
 * panel that lists a data file, a rule of its filter. Such an attribute is
 * never stored on the rows, so the setting would have nothing to show and the
 * rule would never match.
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

    for (const { path, nodeType, entries, panel } of stageColumnMappings(
      stage,
    )) {
      problems.push(
        ...findEncryptedTargets(entries, variables, [...stagePath, ...path]),
      );

      if (panel !== undefined) {
        problems.push(
          ...findUnmappedFilterRules(
            panel.value,
            entries,
            nodeType,
            variables,
            [...stagePath, 'panels', panel.index],
          ),
        );
        continue;
      }

      if (stage.type === 'NameGeneratorRoster') {
        const mapped = new Set(entries.map(({ variable }) => variable));
        for (const {
          setting,
          variable,
          path: settingPath,
        } of rosterSettingVariables(stage)) {
          // A value that is not an attribute (one that does not exist, or the
          // nomination order) is left to reference validation.
          if (
            ownRecord(variables, variable) === undefined ||
            mapped.has(variable)
          ) {
            continue;
          }
          problems.push({
            path: [...stagePath, ...settingPath],
            message: `${ROSTER_SETTING_DESCRIPTIONS[setting]} the attribute "${nameOf(variables, variable)}", but no column of the data file is mapped to it. Map a column to this attribute, or choose another attribute.`,
          });
        }
      }
    }
  });

  return problems;
};
