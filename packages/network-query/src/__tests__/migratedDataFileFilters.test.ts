import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  collectMigrationResources,
  createProtocolObjectId,
  dataFileAnswer,
  type Filter,
  migrateProtocol,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
  type NcNode,
  VariableValueSchema,
} from '@codaco/shared-consts';

import filter from '../filter.ts';

/**
 * Which rows of a data file a side panel lists before and after the
 * migration from schema 8 to 9, when its filter has rules about a
 * categorical attribute that the file gives.
 *
 * Schema 8's interview (`@codaco/interview@11.0.0`) stored such an attribute
 * as the file wrote it: from a CSV cell it tried to read JSON and otherwise
 * kept the text (`getVariableTypeReplacements`), and from a JSON network it
 * kept the value (`loadExternalData`). A cell naming one option, such as
 * `friend`, was that option on its own. Schema 9 stores it as a list of that
 * one option (`dataFileAnswer`), as an answer given during the interview is
 * stored. This package compares a rule with a value by the same rules in
 * both schemas, so each schema 8 filter is evaluated here on the rows as
 * schema 8 stored them, and each migrated filter on the rows as schema 9
 * stores them.
 *
 * Where the two differ, the schema 9 result is the one that the migration
 * notes state: a rule that matched no row is removed, and a filter left with
 * no rules is removed, so a side panel whose filter matched no row now lists
 * every row.
 */

type Rule = Filter['rules'][number];
type Operator = Extract<Rule['options'], { attribute: unknown }>['operator'];

const OPTIONS = ['friend', 'family', 'colleague'];

const nodeRule = (
  attribute: string,
  operator: Operator,
  value?: string | number | string[],
): Rule => ({
  id: createProtocolObjectId(),
  type: 'node',
  options: {
    type: 'person',
    attribute: asEntityAttributeReference(attribute),
    operator,
    ...(value === undefined ? {} : { value }),
  },
});
const includesFriendOrFamily = nodeRule('category', 'INCLUDES', [
  'friend',
  'family',
]);
const youngerThan30 = nodeRule('age', 'LESS_THAN', 30);
const olderThan30 = nodeRule('age', 'GREATER_THAN', 30);

// The rows of the data files, as the cells of each column. `a` is a friend
// aged 20, `b` family aged 40, `c` a colleague aged 25, and `d`, aged 50,
// has no category.
type Row = { id: string; category?: string | string[]; age: number };
const singleOptions: Row[] = [
  { id: 'a', category: 'friend', age: 20 },
  { id: 'b', category: 'family', age: 40 },
  { id: 'c', category: 'colleague', age: 25 },
  { id: 'd', age: 50 },
];

// The same people, with `b` in a list of two options: a column that
// contains both single options and lists.
const someLists: Row[] = singleOptions.map((row) =>
  row.id === 'b' ? { ...row, category: ['family', 'friend'] } : row,
);

const csvCell = (value: string | string[] | number | undefined) => {
  if (value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

const csvFile = (rows: readonly Row[]) =>
  [
    'Name,Category,Age',
    ...rows.map((row) =>
      [row.id, csvCell(row.category), csvCell(row.age)].join(','),
    ),
  ].join('\n');

const jsonFile = (rows: readonly Row[]) =>
  JSON.stringify({
    nodes: rows.map((row) => ({
      [entityAttributesProperty]: {
        Name: row.id,
        ...(row.category === undefined ? {} : { Category: row.category }),
        Age: row.age,
      },
    })),
  });

type FilterCase = {
  name: string;
  filter: Filter;
  schema8: string[];
  schema9: string[];
};

// Rules whose meaning changes, for a column of single options.
const changedCases: FilterCase[] = [
  {
    name: 'one rule, "includes" two options',
    filter: { rules: [includesFriendOrFamily] },
    schema8: ['a', 'b'],
    schema9: ['a', 'b'],
  },
  {
    name: 'AND, "includes" two options and another rule',
    filter: { join: 'AND', rules: [includesFriendOrFamily, olderThan30] },
    schema8: ['b'],
    schema9: ['b'],
  },
  {
    name: 'OR, "includes" two options and another rule',
    filter: { join: 'OR', rules: [includesFriendOrFamily, youngerThan30] },
    schema8: ['a', 'b', 'c'],
    schema9: ['a', 'b', 'c'],
  },
  {
    name: 'one rule, "includes" every option',
    filter: { rules: [nodeRule('category', 'INCLUDES', OPTIONS)] },
    schema8: ['a', 'b', 'c'],
    schema9: ['a', 'b', 'c'],
  },
  {
    name: 'OR, "is exactly" one option, which matched no row, and another rule',
    filter: {
      join: 'OR',
      rules: [nodeRule('category', 'EXACTLY', ['friend']), olderThan30],
    },
    schema8: ['b', 'd'],
    schema9: ['b', 'd'],
  },
  {
    name: 'one rule, "is not" one option, which matched every row',
    filter: { rules: [nodeRule('category', 'NOT', ['friend'])] },
    schema8: ['a', 'b', 'c', 'd'],
    schema9: ['a', 'b', 'c', 'd'],
  },
  {
    name: 'OR, "is not" one option, which matched every row, and another rule',
    filter: {
      join: 'OR',
      rules: [nodeRule('category', 'NOT', ['friend']), olderThan30],
    },
    schema8: ['a', 'b', 'c', 'd'],
    schema9: ['a', 'b', 'c', 'd'],
  },
  {
    name: 'AND, no options selected, which matched every row, and another rule',
    filter: {
      join: 'AND',
      rules: [nodeRule('category', 'OPTIONS_EQUALS', 0), olderThan30],
    },
    schema8: ['b', 'd'],
    schema9: ['b', 'd'],
  },
  // Schema 9 has no rule that matches no row, so these lose the rule.
  {
    name: 'one rule, "is exactly" one option, which matched no row',
    filter: { rules: [nodeRule('category', 'EXACTLY', ['friend'])] },
    schema8: [],
    schema9: ['a', 'b', 'c', 'd'],
  },
  {
    name: 'AND, more than no options selected, which matched no row, and another rule',
    filter: {
      join: 'AND',
      rules: [nodeRule('category', 'OPTIONS_GREATER_THAN', 0), olderThan30],
    },
    schema8: [],
    schema9: ['b', 'd'],
  },
];

// Rules that match the same rows in both schemas, which are kept.
const keptCases: FilterCase[] = [
  {
    name: '"excludes" two options',
    filter: { rules: [nodeRule('category', 'EXCLUDES', ['friend', 'family'])] },
    schema8: ['c', 'd'],
    schema9: ['c', 'd'],
  },
  {
    name: '"includes" one option',
    filter: { rules: [nodeRule('category', 'INCLUDES', ['friend'])] },
    schema8: ['a'],
    schema9: ['a'],
  },
  {
    name: '"has no answer"',
    filter: { rules: [nodeRule('category', 'NOT_EXISTS')] },
    schema8: ['d'],
    schema9: ['d'],
  },
];

// A column with lists: schema 8 read each list as a list, and each single
// option on its own, so no set of schema 9 rules lists the same rows, and
// the rules are kept.
const someListsCases: FilterCase[] = [
  {
    name: 'one rule, "includes" two options',
    filter: { rules: [includesFriendOrFamily] },
    schema8: ['a', 'b'],
    schema9: ['b'],
  },
];

type FileCase = {
  file: string;
  kind: 'csv' | 'json';
  rows: readonly Row[];
  cases: readonly FilterCase[];
};

const files: FileCase[] = [
  ...(['csv', 'json'] as const).map((kind) => ({
    file: `single.${kind}`,
    kind,
    rows: singleOptions,
    cases: [...changedCases, ...keptCases],
  })),
  ...(['csv', 'json'] as const).map((kind) => ({
    file: `lists.${kind}`,
    kind,
    rows: someLists,
    cases: someListsCases,
  })),
];

const nameGenerator = (
  id: string,
  dataSource: string,
  panelFilter: Filter,
) => ({
  id,
  type: 'NameGenerator',
  label: id,
  subject: { entity: 'node', type: 'person' },
  form: {
    title: 'Add a person',
    fields: [{ variable: 'name', prompt: 'Name?' }],
  },
  prompts: [{ id: `${id}-prompt`, text: 'Who else?' }],
  panels: [
    {
      id: `${id}-panel`,
      title: 'From the file',
      dataSource,
      filter: panelFilter,
    },
  ],
});

const stageId = (file: string, index: number) => `${file}-${index}`;

const schema8Protocol = {
  name: 'Rules about the options of data files',
  schemaVersion: 8,
  codebook: {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          name: { name: 'Name', type: 'text', component: 'Text' },
          category: {
            name: 'Category',
            type: 'categorical',
            component: 'CheckboxGroup',
            options: OPTIONS.map((value) => ({ label: value, value })),
          },
          age: { name: 'Age', type: 'number', component: 'Number' },
        },
      },
    },
    edge: {},
  },
  assetManifest: Object.fromEntries(
    files.map(({ file }) => [
      file,
      { id: file, type: 'network', name: file, source: file },
    ]),
  ),
  stages: files.flatMap(({ file, cases }) =>
    cases.map((testCase, index) =>
      nameGenerator(
        stageId(file, index),
        file,
        structuredClone(testCase.filter),
      ),
    ),
  ),
};

const contentOf = ({ kind, rows }: FileCase) =>
  kind === 'csv' ? csvFile(rows) : jsonFile(rows);

const migrated = migrateProtocol(
  structuredClone(schema8Protocol),
  9,
  await collectMigrationResources(
    schema8Protocol,
    files.map((fileCase) => ({
      id: fileCase.file,
      name: fileCase.file,
      data: contentOf(fileCase),
    })),
  ),
);

const [personType, person] =
  Object.entries(migrated.codebook.node ?? {})[0] ?? [];
if (personType === undefined || person === undefined) {
  throw new Error('Expected the migrated Person type');
}

// Schema 8 kept a CSV cell of a categorical attribute as JSON where it was
// JSON, and as text otherwise; a number attribute as a number. A JSON
// network's values were kept as they were. An empty cell was no value.
const schema8Value = (kind: 'csv' | 'json', column: string, cell: unknown) => {
  if (kind === 'json' || typeof cell !== 'string') return cell;
  if (column === 'Age') return Number(cell);
  if (column !== 'Category') return cell;
  try {
    return JSON.parse(cell) as unknown;
  } catch {
    return cell;
  }
};

const SCHEMA_8_IDS: Record<string, string> = {
  Name: 'name',
  Category: 'category',
  Age: 'age',
};

/** The cells of each row, by heading, as the interview reads the file. */
const cellsOf = (fileCase: FileCase): Record<string, unknown>[] =>
  fileCase.rows.map((row) => {
    if (fileCase.kind === 'json') {
      return {
        Name: row.id,
        ...(row.category === undefined ? {} : { Category: row.category }),
        Age: row.age,
      };
    }
    return {
      Name: row.id,
      Category:
        row.category === undefined
          ? ''
          : typeof row.category === 'string'
            ? row.category
            : JSON.stringify(row.category),
      Age: String(row.age),
    };
  });

const network = (
  fileCase: FileCase,
  attributesOf: (cells: Record<string, unknown>) => Record<string, unknown>,
  type: string,
): NcNetwork => ({
  nodes: cellsOf(fileCase).map((cells, index): NcNode => ({
    [entityPrimaryKeyProperty]: fileCase.rows[index]?.id ?? '',
    type,
    [entityAttributesProperty]: Object.fromEntries(
      Object.entries(attributesOf(cells)).map(([key, value]) => [
        key,
        VariableValueSchema.parse(value),
      ]),
    ),
  })),
  edges: [],
  ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
});

const schema8Rows = (fileCase: FileCase) =>
  network(
    fileCase,
    (cells) =>
      Object.fromEntries(
        Object.entries(cells).flatMap(([column, cell]) => {
          const key = SCHEMA_8_IDS[column];
          if (key === undefined || cell === '' || cell === undefined) return [];
          return [[key, schema8Value(fileCase.kind, column, cell)]];
        }),
      ),
    'person',
  );

type Panel = {
  filter?: Filter;
  columnMapping?: { column: string; variable: string; option?: unknown }[];
};

const panelOf = (id: string): Panel => {
  const stage = migrated.stages.find(
    (candidate) =>
      'label' in candidate &&
      typeof candidate.label === 'object' &&
      Object.values(candidate.label).includes(id),
  );
  const panel =
    stage !== undefined && 'panels' in stage && Array.isArray(stage.panels)
      ? (stage.panels[0] as Panel | undefined)
      : undefined;
  if (panel === undefined) throw new Error(`No migrated panel ${id}`);
  return panel;
};

// Schema 9 stores each mapped column in its attribute, as `dataFileAnswer`
// reads it.
const schema9Rows = (fileCase: FileCase, panel: Panel) =>
  network(
    fileCase,
    (cells) =>
      Object.fromEntries(
        (panel.columnMapping ?? []).flatMap(({ column, variable }) => {
          const definition = person.variables?.[variable];
          if (definition === undefined) return [];
          const answer = dataFileAnswer(
            definition,
            cells[column],
            fileCase.kind,
          );
          return answer === undefined ? [] : [[variable, answer]];
        }),
      ),
    personType,
  );

const listed = (stageFilter: Filter | undefined, rows: NcNetwork) =>
  (stageFilter === undefined ? rows.nodes : filter(stageFilter)(rows).nodes)
    .map((node) => node[entityPrimaryKeyProperty])
    .toSorted();

describe('side panel filters about the options of a data file, migrated from schema 8 to 9', () => {
  describe.each(files)('$file', (fileCase) => {
    it.each(fileCase.cases.map((testCase, index) => ({ ...testCase, index })))(
      '$name',
      ({ filter: schema8, schema8: before, schema9: after, index }) => {
        expect(listed(schema8, schema8Rows(fileCase))).toEqual(before);
        const panel = panelOf(stageId(fileCase.file, index));
        expect(listed(panel.filter, schema9Rows(fileCase, panel))).toEqual(
          after,
        );
      },
    );
  });
});
