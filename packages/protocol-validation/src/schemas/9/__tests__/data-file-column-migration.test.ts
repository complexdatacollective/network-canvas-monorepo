import { describe, expect, it } from 'vitest';

import { withOriginalCodebookKeys } from '../../../__tests__/testIds.ts';
import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import {
  columnCanBeStoredIn,
  dataFileAnswer,
} from '../../../utils/dataFileAnswers.ts';
import {
  collectDataFileColumns,
  type DataFileColumn,
  readDataFileColumns,
} from '../../../utils/dataFileColumns.ts';
import { valueAt } from '../../../utils/protocolObjectIdRewrite.ts';
import { isVariableId } from '../codebook-ids.ts';
import { mapDataFileColumns } from '../data-file-column-migration.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import { completeProtocol } from './complete-localized-protocol.ts';
import { asSchema8Protocol } from './schema-8-protocol.ts';

type Path = (string | number)[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordAt = (root: unknown, path: Path): Record<string, unknown> => {
  const value = valueAt(root, path);
  if (!isRecord(value)) throw new Error(`No record at ${path.join('.')}`);
  return value;
};

const stageNamed = (protocol: unknown, id: string) => {
  const stages = valueAt(protocol, ['stages']);
  const stage = Array.isArray(stages)
    ? stages.find((candidate) => isRecord(candidate) && candidate.id === id)
    : undefined;
  if (!isRecord(stage)) throw new Error(`No stage ${id}`);
  return stage;
};

const stageOfType = (protocol: unknown, type: string) => {
  const stages = valueAt(protocol, ['stages']);
  const stage = Array.isArray(stages)
    ? stages.find((candidate) => isRecord(candidate) && candidate.type === type)
    : undefined;
  if (!isRecord(stage)) throw new Error(`No ${type} stage`);
  return stage;
};

// The complete fixture as schema 8 held it. Its roster stage and the second
// side panel of its Name Generator read the data file `roster`, for the node
// type `person`, whose attributes include `name` ("Name") and `nickname`
// ("Nickname"). The roster's card, sort and search settings name `name`.
const schema8 = () => asSchema8Protocol(completeProtocol());

/**
 * The fixture migrated to schema 9 with `dataFileColumns`, with each node
 * type and attribute under the key the fixture gave it, and each attribute
 * that the migration created under its name.
 */
const migrate = (document: unknown, dataFileColumns?: unknown) =>
  withOriginalCodebookKeys(
    migrateProtocol(
      document,
      9,
      dataFileColumns === undefined ? {} : { dataFileColumns },
    ),
    document,
  );

/** Columns of a data file whose values are all text. */
const textColumns = (...headings: string[]) =>
  headings.map((heading) => ({
    heading,
    inferredType: { type: 'text' },
    sampleValues: [],
  }));

const personVariables = (migrated: unknown) =>
  recordAt(migrated, ['codebook', 'node', 'person', 'variables']);

const roster = (migrated: unknown) =>
  stageOfType(migrated, 'NameGeneratorRoster');

const externalPanel = (migrated: unknown) => {
  const panels = valueAt(stageOfType(migrated, 'NameGenerator'), ['panels']);
  const panel = Array.isArray(panels)
    ? panels.find(
        (candidate) =>
          isRecord(candidate) && candidate.dataSource !== 'existing',
      )
    : undefined;
  if (!isRecord(panel)) throw new Error('No panel reading a data file');
  return panel;
};

describe('the columns of data files, in the 8 to 9 migration', () => {
  it.each([
    ['a CSV file', 'roster.csv', 'name,Nickname,email\nAda,Countess,ada@x\n'],
    [
      'a JSON network',
      'roster.json',
      JSON.stringify({
        nodes: [{ attributes: { name: 'Ada', Nickname: 'C', email: 'a@x' } }],
      }),
    ],
  ])(
    'maps every column of %s that a host reads, creating a text attribute for each column the codebook does not declare',
    async (_kind, source, data) => {
      const document = schema8();
      recordAt(document, ['assetManifest', 'roster']).source = source;
      const dataFileColumns = await collectDataFileColumns(document, [
        { id: 'roster', name: source, data },
      ]);
      expect(dataFileColumns).toEqual({
        roster: textColumns('name', 'Nickname', 'email').map((column) => ({
          ...column,
          sampleValues: [expect.any(String)],
          storableTypes: [],
          optionValues: [expect.any(String)],
        })),
      });

      const migrated = migrate(document, dataFileColumns);

      // `name` is an attribute's id, `Nickname` an attribute's name, and
      // `email` names neither, so it gets a text attribute of its own.
      const mapping = [
        { column: 'name', variable: 'name' },
        { column: 'Nickname', variable: 'nickname' },
        { column: 'email', variable: 'email' },
      ];
      expect(roster(migrated).columnMapping).toEqual(mapping);
      expect(externalPanel(migrated).columnMapping).toEqual(mapping);
      expect(personVariables(migrated).email).toEqual({
        name: 'email',
        type: 'text',
      });
    },
  );

  it('gives the attribute for a column the same id each time, and every stage that reads the file for that node type maps the column to it', () => {
    const document = schema8();
    const dataFileColumns = { roster: textColumns('email') };
    const emailOf = (stage: Record<string, unknown>) =>
      (stage.columnMapping as { column: string; variable: string }[]).find(
        ({ column }) => column === 'email',
      )?.variable;
    const first = migrateProtocol(document, 9, { dataFileColumns });
    const second = migrateProtocol(document, 9, { dataFileColumns });

    const email = emailOf(roster(first));
    expect(email).toEqual(expect.toSatisfy(isVariableId));
    expect(emailOf(roster(second))).toBe(email);
    expect(emailOf(externalPanel(first))).toBe(email);
  });

  it('follows the codebook ids that the migration gives, and the result validates', () => {
    const migrated = migrateProtocol(schema8(), 9, {
      dataFileColumns: { roster: textColumns('name', 'Nickname', 'email') },
    });
    const stage = roster(migrated);
    const subject = recordAt(stage, ['subject']);
    const [nodeType] = Array.isArray(subject.types) ? subject.types : [];
    const variables = recordAt(migrated, [
      'codebook',
      'node',
      String(nodeType),
      'variables',
    ]);
    const mapped = (stage.columnMapping as { variable: string }[]).map(
      ({ variable }) => variable,
    );
    expect(mapped).toHaveLength(3);
    for (const variable of mapped) {
      expect(Object.keys(variables)).toContain(variable);
    }
    // The settings named the heading `name`; they now name the id of the
    // attribute that its column is mapped to.
    expect(valueAt(stage, ['searchOptions', 'matchProperties'])).toEqual([
      mapped[0],
    ]);
    expect(ProtocolSchemaV9.safeParse(migrated).success).toBe(true);
  });

  it("rewrites the roster's card, sort and search settings to the attributes that their columns are mapped to", () => {
    const document = schema8();
    const stage = stageNamed(document, 'roster');
    stage.searchOptions = { fuzziness: 0.5, matchProperties: ['Nickname'] };
    stage.cardOptions = {
      additionalProperties: [{ label: 'Card', variable: 'email' }],
    };
    stage.sortOptions = {
      sortOrder: [
        { property: '*', direction: 'desc' },
        { property: 'Nickname', direction: 'asc' },
      ],
      sortableProperties: [{ label: 'Sort', variable: 'name' }],
    };

    const migrated = migrate(document, {
      roster: textColumns('name', 'Nickname', 'email'),
    });
    const migratedRoster = roster(migrated);

    expect(
      valueAt(migratedRoster, ['searchOptions', 'matchProperties']),
    ).toEqual(['nickname']);
    expect(
      valueAt(migratedRoster, [
        'cardOptions',
        'additionalProperties',
        0,
        'variable',
      ]),
    ).toBe('email');
    expect(valueAt(migratedRoster, ['sortOptions', 'sortOrder'])).toMatchObject(
      [
        { property: '*', direction: 'desc' },
        { property: 'nickname', direction: 'asc' },
      ],
    );
    expect(
      valueAt(migratedRoster, [
        'sortOptions',
        'sortableProperties',
        0,
        'variable',
      ]),
    ).toBe('name');
  });

  it('maps a column that a setting names even when the file does not have it', () => {
    const migrated = migrate(schema8(), { roster: textColumns('email') });
    expect(roster(migrated).columnMapping).toEqual([
      { column: 'email', variable: 'email' },
      { column: 'name', variable: 'name' },
    ]);
  });

  it.each([
    [
      'matches an encrypted attribute',
      'name',
      (document: Record<string, unknown>) => {
        document.experiments = { encryptedVariables: true };
        recordAt(document, [
          'codebook',
          'node',
          'person',
          'variables',
          'name',
        ]).encrypted = true;
      },
    ],
    [
      'cannot be the name of an attribute',
      'bell\u0007',
      (_document: Record<string, unknown>) => undefined,
    ],
  ])(
    'removes each roster setting that names a column that %s, so the protocol still upgrades',
    (_case, heading, prepare) => {
      const document = schema8();
      prepare(document);
      const stage = stageNamed(document, 'roster');
      stage.searchOptions = { fuzziness: 0.5, matchProperties: [heading] };
      stage.cardOptions = {
        additionalProperties: [{ label: 'Card', variable: heading }],
      };
      stage.sortOptions = {
        sortOrder: [
          { property: '*', direction: 'desc' },
          { property: heading, direction: 'asc' },
        ],
        sortableProperties: [{ label: 'Sort', variable: heading }],
      };

      // `migrateProtocol` refuses a migrated protocol that does not validate.
      const migrated = migrate(document, {
        roster: textColumns(heading, 'email'),
      });
      const migratedRoster = roster(migrated);

      expect(migratedRoster.columnMapping).toEqual([
        { column: 'email', variable: 'email' },
      ]);
      expect(migratedRoster.searchOptions).toBeUndefined();
      expect(
        valueAt(migratedRoster, ['cardOptions', 'additionalProperties']),
      ).toEqual([]);
      expect(
        valueAt(migratedRoster, ['sortOptions', 'sortableProperties']),
      ).toEqual([]);
      expect(
        valueAt(migratedRoster, ['sortOptions', 'sortOrder']),
      ).toMatchObject([{ property: '*', direction: 'desc' }]);
    },
  );

  it('keeps a search setting that still names a mapped column after another is removed', () => {
    const document = schema8();
    stageNamed(document, 'roster').searchOptions = {
      fuzziness: 0.5,
      matchProperties: ['bell\u0007', 'Nickname'],
    };
    const migrated = migrate(document, { roster: textColumns('Nickname') });
    expect(roster(migrated).searchOptions).toEqual({
      fuzziness: 0.5,
      matchProperties: ['nickname'],
    });
  });

  it.each([
    ['no columns are given', undefined],
    ['the columns of another file are given', { other: textColumns('email') }],
  ])(
    'maps only the columns that the roster settings name when %s, and none on a side panel',
    (_case, dataFileColumns) => {
      const migrated = migrate(schema8(), dataFileColumns);
      expect(roster(migrated).columnMapping).toEqual([
        { column: 'name', variable: 'name' },
      ]);
      expect(externalPanel(migrated).columnMapping).toEqual([]);
      expect(Object.keys(personVariables(migrated))).not.toContain('email');
    },
  );

  it('gives a new attribute the type inferred for its column, and text to one that a setting names but the file does not have', () => {
    const document = schema8();
    stageNamed(document, 'roster').searchOptions = {
      fuzziness: 0.5,
      matchProperties: ['missing'],
    };
    const migrated = migrate(document, {
      roster: [
        { heading: 'age', inferredType: { type: 'number' }, sampleValues: [] },
        {
          heading: 'born',
          inferredType: { type: 'datetime', resolution: 'full' },
          sampleValues: [],
        },
        {
          heading: 'started',
          inferredType: { type: 'datetime', resolution: 'month' },
          sampleValues: [],
        },
        { heading: 'email', inferredType: { type: 'text' }, sampleValues: [] },
      ],
    });
    const variables = personVariables(migrated);

    expect(variables.age).toEqual({ name: 'age', type: 'number' });
    expect(variables.born).toEqual({ name: 'born', type: 'datetime' });
    expect(variables.started).toEqual({
      name: 'started',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { type: 'month' },
    });
    expect(variables.email).toEqual({ name: 'email', type: 'text' });
    expect(variables.missing).toEqual({ name: 'missing', type: 'text' });
  });

  it('names a new attribute after its heading, made NFC and trimmed', () => {
    const migrated = migrate(schema8(), { roster: textColumns(' Café ') });
    expect(personVariables(migrated)['Café']).toEqual({
      name: 'Café',
      type: 'text',
    });
    expect(externalPanel(migrated).columnMapping).toEqual([
      { column: ' Café ', variable: 'Café' },
    ]);
  });

  it('follows the name of a new attribute with a number when the node type already has that name, ignoring case', () => {
    const document = schema8();
    recordAt(document, ['codebook', 'node', 'person', 'variables'])['name-2'] =
      { name: 'NAME 2', type: 'text' };
    const migrated = migrate(document, {
      roster: textColumns('NAME', 'nickname'),
    });

    // `NAME` is not the name "Name" exactly, so it does not match it.
    expect(personVariables(migrated)['NAME 3']).toEqual({
      name: 'NAME 3',
      type: 'text',
    });
    // `nickname` is the id of "Nickname", so it matches.
    expect(externalPanel(migrated).columnMapping).toEqual([
      { column: 'NAME', variable: 'NAME 3' },
      { column: 'nickname', variable: 'nickname' },
    ]);
  });

  it('leaves a column unmapped when its heading cannot be the name of an attribute', () => {
    const migrated = migrate(schema8(), {
      roster: textColumns('   ', 'bell\u0007', 'email'),
    });
    expect(externalPanel(migrated).columnMapping).toEqual([
      { column: 'email', variable: 'email' },
    ]);
    expect(
      Object.values(personVariables(migrated)).map((variable) =>
        isRecord(variable) ? variable.name : undefined,
      ),
    ).not.toContain('bell\u0007');
  });
});

describe('mapDataFileColumns', () => {
  const protocolWith = (variables: Record<string, unknown>) => ({
    codebook: {
      node: { person: { name: 'Person', variables } },
    },
    stages: [
      {
        type: 'NameGenerator',
        subject: { entity: 'node', type: 'person' },
        panels: [{ dataSource: 'file' }, { dataSource: 'existing' }],
      },
    ],
  });
  const panels = (protocol: unknown) =>
    valueAt(protocol, ['stages', 0, 'panels']);

  it('leaves a column that matches an encrypted attribute unmapped, as the file is stored without encryption', () => {
    const protocol = protocolWith({
      secret: { name: 'Secret', type: 'text', encrypted: true },
      plain: { name: 'Plain', type: 'text' },
    });
    mapDataFileColumns(protocol, { file: textColumns('Secret', 'Plain') });
    expect(panels(protocol)).toEqual([
      {
        dataSource: 'file',
        columnMapping: [{ column: 'Plain', variable: 'plain' }],
      },
      { dataSource: 'existing' },
    ]);
  });

  it('reads the columns defensively, as a host passes them untyped', () => {
    const protocol = protocolWith({ plain: { name: 'Plain', type: 'text' } });
    mapDataFileColumns(protocol, {
      file: [
        'Plain',
        { heading: 7 },
        { heading: 'Plain', inferredType: { type: 'text' } },
        { heading: 'b', inferredType: { type: 'number' } },
        { heading: 'b', inferredType: { type: 'text' } },
        { heading: 'c', inferredType: { type: 'datetime' } },
        { heading: 'd', inferredType: 'number' },
      ],
    });
    const [panel] = panels(protocol) as {
      columnMapping: { column: string; variable: string }[];
    }[];
    // A heading given twice keeps its first type, and a type that is not
    // one that `inferColumnType` gives is text.
    const created = (column: string) => {
      const entry = panel?.columnMapping.find((item) => item.column === column);
      return valueAt(protocol, [
        'codebook',
        'node',
        'person',
        'variables',
        String(entry?.variable),
      ]);
    };
    expect(panel?.columnMapping).toEqual([
      { column: 'Plain', variable: 'plain' },
      { column: 'b', variable: expect.toSatisfy(isVariableId) },
      { column: 'c', variable: expect.toSatisfy(isVariableId) },
      { column: 'd', variable: expect.toSatisfy(isVariableId) },
    ]);
    expect(created('b')).toEqual({ name: 'b', type: 'number' });
    expect(created('c')).toEqual({ name: 'c', type: 'text' });
    expect(created('d')).toEqual({ name: 'd', type: 'text' });

    const other = protocolWith({});
    mapDataFileColumns(other, { file: 'a,b' });
    expect(panels(other)).toEqual([
      { dataSource: 'file', columnMapping: [] },
      { dataSource: 'existing' },
    ]);
  });

  // Under schema 8 a panel's rows kept every column under its heading, and a
  // filter rule about an attribute read the column named after it.
  describe('a side panel whose filter names attributes', () => {
    const rule = (attribute: string, operator = 'EXACTLY') => ({
      id: `rule-${attribute}`,
      type: 'node',
      options: { type: 'person', attribute, operator, value: 'Ada' },
    });
    const filtered = (variables: Record<string, unknown>, rules: unknown[]) => {
      const protocol = protocolWith(variables);
      const [panel] = panels(protocol) as Record<string, unknown>[];
      if (panel === undefined) throw new Error('No panel');
      panel.filter = { join: 'AND', rules };
      return protocol;
    };

    it('maps the column that each rule reads, even when the file is not given', () => {
      const protocol = filtered(
        {
          name: { name: 'Name', type: 'text' },
          age: { name: 'Age', type: 'number' },
        },
        [rule('name'), rule('age')],
      );
      mapDataFileColumns(protocol, {});
      expect(panels(protocol)).toEqual([
        {
          dataSource: 'file',
          columnMapping: [
            { column: 'Name', variable: 'name' },
            { column: 'Age', variable: 'age' },
          ],
          filter: { join: 'AND', rules: [rule('name'), rule('age')] },
        },
        { dataSource: 'existing' },
      ]);
    });

    // As a roster setting does: the rows have no value for the attribute,
    // as they had none under schema 8, so the rule matches the same rows.
    it('maps the column that a rule reads when a file that can be read does not have it', () => {
      const protocol = filtered(
        {
          name: { name: 'Name', type: 'text' },
          age: { name: 'Age', type: 'number' },
        },
        [rule('age', 'NOT_EXISTS')],
      );
      mapDataFileColumns(protocol, { file: textColumns('Name') });
      expect(panels(protocol)).toEqual([
        {
          dataSource: 'file',
          columnMapping: [
            { column: 'Name', variable: 'name' },
            { column: 'Age', variable: 'age' },
          ],
          filter: { join: 'AND', rules: [rule('age', 'NOT_EXISTS')] },
        },
        { dataSource: 'existing' },
      ]);
    });

    it('removes a rule about an attribute that no column can be stored in, and a filter left with none', () => {
      const protocol = filtered(
        {
          secret: { name: 'Secret', type: 'text', encrypted: true },
          plain: { name: 'Plain', type: 'text' },
        },
        [rule('secret', 'EXISTS'), rule('plain')],
      );
      mapDataFileColumns(protocol, { file: textColumns('Plain') });
      expect(panels(protocol)).toEqual([
        {
          dataSource: 'file',
          columnMapping: [{ column: 'Plain', variable: 'plain' }],
          filter: { join: 'AND', rules: [rule('plain')] },
        },
        { dataSource: 'existing' },
      ]);

      const only = filtered(
        { secret: { name: 'Secret', type: 'text', encrypted: true } },
        [rule('secret', 'EXISTS')],
      );
      mapDataFileColumns(only, {});
      expect(panels(only)).toEqual([
        { dataSource: 'file', columnMapping: [] },
        { dataSource: 'existing' },
      ]);
    });

    it('leaves a rule about an attribute that the codebook does not have for validation to report', () => {
      const protocol = filtered({}, [rule('missing')]);
      mapDataFileColumns(protocol, {});
      expect(panels(protocol)).toEqual([
        {
          dataSource: 'file',
          columnMapping: [],
          filter: { join: 'AND', rules: [rule('missing')] },
        },
        { dataSource: 'existing' },
      ]);
    });
  });

  it('maps nothing on a stage whose node type the codebook does not have', () => {
    const protocol = protocolWith({});
    const stage = recordAt(protocol, ['stages', 0]);
    stage.subject = { entity: 'node', type: 'missing' };
    mapDataFileColumns(protocol, { file: textColumns('a') });
    expect(panels(protocol)).toEqual([
      { dataSource: 'file' },
      { dataSource: 'existing' },
    ]);
  });
});

// Under schema 8 a column that the codebook did not declare was kept on each
// node under its heading, with a type inferred from the values of that one
// file. Columns with the same heading in several files are mapped to one new
// attribute, so its type must be the one inferred from the values of all of
// them (`inferColumnType`), or the interview drops the values that the type
// cannot store (`dataFileAnswer`).
describe('columns of several data files that are mapped to one new attribute', () => {
  type Source = Readonly<{
    file: string;
    place: 'roster' | 'panel';
    sortBy?: string;
  }>;
  const subject = { entity: 'node', type: 'person' };

  const protocolReading = (
    sources: readonly Source[],
    variables: Record<string, unknown> = {},
  ) => ({
    codebook: { node: { person: { name: 'Person', variables } } },
    stages: sources.map(({ file, place, sortBy }, index) =>
      place === 'roster'
        ? {
            id: `stage-${index}`,
            type: 'NameGeneratorRoster',
            subject,
            dataSource: file,
            ...(sortBy === undefined
              ? {}
              : {
                  sortOptions: {
                    sortOrder: [{ property: sortBy, direction: 'asc' }],
                  },
                }),
          }
        : {
            id: `stage-${index}`,
            type: 'NameGenerator',
            subject,
            panels: [{ dataSource: file }],
          },
    ),
  });

  const readFiles = async (files: Record<string, string>) =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(files).map(
          async ([id, content]) =>
            [id, await readDataFileColumns({ content, kind: 'csv' })] as const,
        ),
      ),
    );

  /** Each column mapping of the protocol, with the file that it reads. */
  const mappingsOf = (protocol: unknown) => {
    const stages = valueAt(protocol, ['stages']);
    if (!Array.isArray(stages)) throw new Error('No stages');
    return stages.flatMap((stage: unknown) => {
      if (!isRecord(stage)) return [];
      const panels = Array.isArray(stage.panels) ? stage.panels : [];
      return [stage, ...panels].flatMap((holder: unknown) =>
        isRecord(holder) &&
        typeof holder.dataSource === 'string' &&
        Array.isArray(holder.columnMapping)
          ? (
              holder.columnMapping as { column: string; variable: string }[]
            ).map((entry) => ({ file: String(holder.dataSource), ...entry }))
          : [],
      );
    });
  };

  /**
   * Each mapped column whose attribute cannot store every one of its values
   * (`columnCanBeStoredIn`, the rule by which Architect maps a column).
   */
  const unstorableColumns = (
    protocol: unknown,
    columns: Record<string, readonly DataFileColumn[]>,
  ) => {
    const variables = recordAt(protocol, [
      'codebook',
      'node',
      'person',
      'variables',
    ]);
    const mappings = mappingsOf(protocol);
    expect(mappings.length).toBeGreaterThan(0);
    return mappings.flatMap(({ file, column, variable }) => {
      const read = columns[file]?.find(({ heading }) => heading === column);
      const target = variables[variable];
      if (
        read === undefined ||
        !isRecord(target) ||
        typeof target.type !== 'string'
      ) {
        throw new Error(`Cannot read the mapping of ${file}: ${column}`);
      }
      return columnCanBeStoredIn(read, { type: target.type })
        ? []
        : [`${file}: ${column} in a ${target.type} attribute`];
    });
  };

  const createdAttribute = (protocol: unknown) => {
    const variables = Object.values(
      recordAt(protocol, ['codebook', 'node', 'person', 'variables']),
    );
    expect(variables).toHaveLength(1);
    return variables[0];
  };

  const twoRosters: Source[] = [
    { file: 'first', place: 'roster' },
    { file: 'second', place: 'roster' },
  ];

  it.each([
    [
      'two roster stages',
      twoRosters,
      'Age\n42\n',
      'Age\nunknown\n',
      { name: 'Age', type: 'text' },
    ],
    [
      'a roster stage and a side panel',
      [
        { file: 'first', place: 'roster' },
        { file: 'second', place: 'panel' },
      ],
      'Age\n42\n',
      'Age\nunknown\n',
      { name: 'Age', type: 'text' },
    ],
    [
      'two side panels',
      [
        { file: 'first', place: 'panel' },
        { file: 'second', place: 'panel' },
      ],
      'Age\n42\n',
      'Age\nunknown\n',
      { name: 'Age', type: 'text' },
    ],
    [
      'a column of numbers and a column of dates',
      twoRosters,
      'Age\n42\n',
      'Age\n2020-01-02\n',
      { name: 'Age', type: 'text' },
    ],
    [
      'a column of whole dates and a column of months, as one column with both is',
      twoRosters,
      'Born\n2020-01-02\n',
      'Born\n2020-03\n',
      { name: 'Born', type: 'text' },
    ],
    [
      'headings that become the same name',
      twoRosters,
      ' Age \n42\n',
      'Age\nunknown\n',
      { name: 'Age', type: 'text' },
    ],
    [
      'two columns of numbers',
      twoRosters,
      'Age\n42\n',
      'Age\n7\n',
      { name: 'Age', type: 'number' },
    ],
  ] satisfies [string, Source[], string, string, unknown][])(
    'gives the attribute a type that stores the values of both: %s',
    async (_case, sources, first, second, expected) => {
      const columns = await readFiles({ first, second });
      const protocol = protocolReading(sources);
      mapDataFileColumns(protocol, columns);

      expect(
        new Set(mappingsOf(protocol).map(({ variable }) => variable)),
      ).toHaveLength(1);
      expect(createdAttribute(protocol)).toEqual(expected);
      expect(unstorableColumns(protocol, columns)).toEqual([]);
    },
  );

  it('keeps every value of the second file on its nodes, as schema 8 did', async () => {
    const columns = await readFiles({
      first: 'Age\n42\n',
      second: 'Age\nunknown\n',
    });
    const protocol = protocolReading(twoRosters);
    mapDataFileColumns(protocol, columns);
    const target = createdAttribute(protocol) as { type: string };

    expect(dataFileAnswer(target, 'unknown', 'csv')).toBe('unknown');
    expect(dataFileAnswer(target, '42', 'csv')).toBe('42');
  });

  it('gives the attribute the text type when a stage that maps a column to it reads a file that could not be read', async () => {
    const protocol = protocolReading([
      { file: 'first', place: 'roster' },
      { file: 'second', place: 'roster', sortBy: 'Age' },
    ]);
    mapDataFileColumns(protocol, await readFiles({ first: 'Age\n42\n' }));
    expect(createdAttribute(protocol)).toEqual({ name: 'Age', type: 'text' });
  });

  it('keeps the inferred type when the other file has no such column', async () => {
    const protocol = protocolReading([
      { file: 'first', place: 'roster' },
      { file: 'second', place: 'roster', sortBy: 'Age' },
    ]);
    mapDataFileColumns(
      protocol,
      await readFiles({ first: 'Age\n42\n', second: 'Name\nAda\n' }),
    );
    expect(mappingsOf(protocol)).toEqual([
      { file: 'first', column: 'Age', variable: expect.any(String) },
      { file: 'second', column: 'Name', variable: expect.any(String) },
      { file: 'second', column: 'Age', variable: expect.any(String) },
    ]);
    const variables = recordAt(protocol, [
      'codebook',
      'node',
      'person',
      'variables',
    ]);
    expect(
      Object.values(variables).find(
        (variable) => isRecord(variable) && variable.name === 'Age',
      ),
    ).toEqual({ name: 'Age', type: 'number' });
  });

  // Schema 8 read a column of a declared attribute by the attribute's type, so
  // a value that the type could not store was not kept as it was written.
  it("maps a column to the declared attribute that it matches, and leaves that attribute's type as it is", async () => {
    const columns = await readFiles({
      first: 'Age\n42\n',
      second: 'Age\nunknown\n',
    });
    const protocol = protocolReading(twoRosters, {
      age: { name: 'Age', type: 'number' },
    });
    mapDataFileColumns(protocol, columns);
    expect(mappingsOf(protocol)).toEqual([
      { file: 'first', column: 'Age', variable: 'age' },
      { file: 'second', column: 'Age', variable: 'age' },
    ]);
    expect(createdAttribute(protocol)).toEqual({ name: 'Age', type: 'number' });
  });
});
