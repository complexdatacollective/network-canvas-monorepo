import { describe, expect, it } from 'vitest';

import { readableDataFiles } from '../../../__tests__/dataFiles.ts';
import { withOriginalCodebookKeys } from '../../../__tests__/testIds.ts';
import { MigrationResourceError } from '../../../migration/errors.ts';
import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import {
  columnCanBeStoredIn,
  dataFileAnswer,
  dataFileOptionColumnsAnswer,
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

/** The ids of every resource of `document`, as a host that has every file. */
const everyFile = (document: unknown) =>
  readableDataFiles(document).suppliedAssetIds;

/**
 * The fixture migrated to schema 9 with `dataFileColumns`, by a host that has
 * every file of the fixture, with each node type and attribute under the key
 * the fixture gave it, and each attribute that the migration created under
 * its name.
 */
const migrate = (document: unknown, dataFileColumns?: unknown) =>
  withOriginalCodebookKeys(
    migrateProtocol(document, 9, {
      suppliedAssetIds: everyFile(document),
      ...(dataFileColumns === undefined ? {} : { dataFileColumns }),
    }),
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
    const suppliedAssetIds = everyFile(document);
    const first = migrateProtocol(document, 9, {
      dataFileColumns,
      suppliedAssetIds,
    });
    const second = migrateProtocol(document, 9, {
      dataFileColumns,
      suppliedAssetIds,
    });

    const email = emailOf(roster(first));
    expect(email).toEqual(expect.toSatisfy(isVariableId));
    expect(emailOf(roster(second))).toBe(email);
    expect(emailOf(externalPanel(first))).toBe(email);
  });

  it('follows the codebook ids that the migration gives, and the result validates', () => {
    const document = schema8();
    const migrated = migrateProtocol(document, 9, {
      suppliedAssetIds: everyFile(document),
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
    const [order] = Object.keys(recordAt(migratedRoster, ['functions']));
    expect(valueAt(migratedRoster, ['sortOptions', 'sortOrder'])).toMatchObject(
      [
        { function: order, direction: 'desc' },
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
      const [order] = Object.keys(recordAt(migratedRoster, ['functions']));
      expect(
        valueAt(migratedRoster, ['sortOptions', 'sortOrder']),
      ).toMatchObject([{ function: order, direction: 'desc' }]);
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

  it('maps only the columns that the roster settings name when the file has no columns, and none on a side panel', () => {
    const migrated = migrate(schema8(), { roster: [] });
    expect(roster(migrated).columnMapping).toEqual([
      { column: 'name', variable: 'name' },
    ]);
    expect(externalPanel(migrated).columnMapping).toEqual([]);
    expect(Object.keys(personVariables(migrated))).not.toContain('email');
  });

  /** The problem that refuses the migration of `document`. */
  const refusalOf = (document: unknown, dataFileColumns?: unknown) => {
    try {
      migrate(document, dataFileColumns);
    } catch (error) {
      if (error instanceof MigrationResourceError) return error.problem;
      throw error;
    }
    throw new Error('The migration was not refused');
  };

  // The fixture's Name Generator, whose side panel reads the file, comes
  // before its roster stage.
  const panelPlace = {
    kind: 'panel',
    stage: 'Name people',
    panel: 'From the roster',
  };

  it.each([
    ['no columns are given', undefined, 'missing'],
    [
      'the columns of another file are given',
      { other: textColumns('email') },
      'missing',
    ],
    [
      'the host found the file missing',
      { roster: { failure: 'missing' } },
      'missing',
    ],
    [
      'the host could not read the file',
      { roster: { failure: 'unreadable' } },
      'unreadable',
    ],
    ['the columns are not a list', { roster: 'name,email' }, 'unreadable'],
  ])(
    'refuses the migration, naming the side panel and the file, when %s',
    (_case, dataFileColumns, kind) => {
      expect(refusalOf(schema8(), dataFileColumns)).toEqual({
        kind,
        file: 'roster.csv',
        place: panelPlace,
      });
    },
  );

  it('names the roster stage that reads a file that is missing', () => {
    const document = schema8();
    const nameGenerator = stageOfType(document, 'NameGenerator');
    nameGenerator.panels = [{ id: 'existing', dataSource: 'existing' }];
    const rosterStage = stageOfType(document, 'NameGeneratorRoster');
    expect(refusalOf(document)).toEqual({
      kind: 'missing',
      file: 'roster.csv',
      place: { kind: 'stage', stage: rosterStage.label },
    });
  });

  it('names a side panel without a title by its stage', () => {
    const document = schema8();
    const [, panel] = valueAt(stageOfType(document, 'NameGenerator'), [
      'panels',
    ]) as Record<string, unknown>[];
    if (panel === undefined) throw new Error('No panel');
    panel.title = '  ';
    expect(refusalOf(document)).toEqual({
      kind: 'missing',
      file: 'roster.csv',
      place: { ...panelPlace, panel: '' },
    });
  });

  // Schema 8 matched a heading with an attribute's name before the
  // migration removed the characters that XML cannot contain from it.
  it('matches a heading with the name that an attribute had in schema 8', () => {
    const document = schema8();
    recordAt(document, ['codebook', 'node', 'person', 'variables']).bell = {
      name: 'Bell\u0007',
      type: 'text',
    };
    // Each attribute but the layout attribute, which becomes a layout.
    const declared = Object.values(
      recordAt(document, ['codebook', 'node', 'person', 'variables']),
    ).filter((variable) => valueAt(variable, ['type']) !== 'layout').length;
    const migrated = migrate(document, { roster: textColumns('Bell\u0007') });
    // Found by its name in schema 9, which no longer has the character.
    const variables = personVariables(migrated);
    const bell = Object.keys(variables).filter(
      (key) => valueAt(variables, [key, 'name']) === 'Bell',
    );
    expect(bell).toHaveLength(1);
    expect(roster(migrated).columnMapping).toEqual([
      { column: 'Bell\u0007', variable: bell[0] },
      { column: 'name', variable: 'name' },
    ]);
    expect(Object.keys(variables)).toHaveLength(declared);
  });

  // The fixture's node type `person` has the layout attribute
  // `layoutPosition`, named "LayoutPosition". Schema 8 read a data file's
  // column as a position in it when the heading was its key or its name, or,
  // in a CSV file, its name or key followed by `_x` or `_y`.
  describe('columns that gave positions in schema 8', () => {
    /** The layout that `migrated` made from `layoutPosition`. */
    const layoutId = (migrated: unknown) => {
      const layouts = recordAt(migrated, ['codebook', 'layouts']);
      const id = Object.keys(layouts).find(
        (key) => valueAt(layouts, [key, 'name']) === 'LayoutPosition',
      );
      if (id === undefined) throw new Error('No layout LayoutPosition');
      return id;
    };

    it('leaves each column that gave a position unmapped, and keeps the key that a heading named as a name for the layout', () => {
      const migrated = migrate(schema8(), {
        roster: textColumns('layoutPosition_x', 'LayoutPosition_y', 'email'),
      });
      expect(roster(migrated).columnMapping).toEqual([
        { column: 'email', variable: 'email' },
        { column: 'name', variable: 'name' },
      ]);
      expect(
        recordAt(migrated, ['codebook', 'node', 'person']).rosterLayoutNames,
      ).toEqual({ layoutPosition: layoutId(migrated) });
    });

    it('keeps no name for a layout that the headings name by its name', () => {
      const migrated = migrate(schema8(), {
        roster: textColumns('LayoutPosition_x', 'LayoutPosition_y'),
      });
      expect(roster(migrated).columnMapping).toEqual([
        { column: 'name', variable: 'name' },
      ]);
      expect(
        recordAt(migrated, ['codebook', 'node', 'person']),
      ).not.toHaveProperty('rosterLayoutNames');
    });

    // Schema 8 read the heading by the name that the layout attribute had
    // then. The layout's name no longer has the character that XML cannot
    // contain, so that name is kept for the layout.
    it('keeps the name that a layout attribute had in schema 8 when the headings name the layout by it', () => {
      const document = schema8();
      recordAt(document, [
        'codebook',
        'node',
        'person',
        'variables',
        'layoutPosition',
      ]).name = 'Layout\u0007Position';
      const migrated = migrate(document, {
        roster: textColumns('Layout\u0007Position_x', 'Layout\u0007Position_y'),
      });
      expect(roster(migrated).columnMapping).toEqual([
        { column: 'name', variable: 'name' },
      ]);
      expect(
        recordAt(migrated, ['codebook', 'node', 'person']).rosterLayoutNames,
      ).toEqual({ 'Layout\u0007Position': layoutId(migrated) });
    });

    // During the interview a node gets each position from one column only.
    it.each([
      ['the whole position', ['layoutPosition', 'LayoutPosition'], {}],
      [
        'the x coordinate',
        ['LayoutPosition_x', 'email', 'layoutPosition_x'],
        { axis: 'x' },
      ],
      [
        'the y coordinate',
        ['layoutPosition_y', 'LayoutPosition_y'],
        { axis: 'y' },
      ],
    ])(
      'refuses a data file whose columns give %s in one layout attribute, naming the file and the columns',
      (_case, headings, axis) => {
        const columns = headings.filter((heading) => heading !== 'email');
        expect(
          refusalOf(schema8(), { roster: textColumns(...headings) }),
        ).toEqual({
          kind: 'layoutPositionClash',
          file: 'roster.csv',
          layout: 'LayoutPosition',
          ...axis,
          columns,
        });
      },
    );

    // As schema 8 read them, and the interview reads them: the coordinates
    // replace the whole position.
    it('migrates a data file with a column of whole positions and columns of coordinates in one layout attribute', () => {
      const migrated = migrate(schema8(), {
        roster: textColumns(
          'LayoutPosition',
          'LayoutPosition_x',
          'LayoutPosition_y',
        ),
      });
      expect(roster(migrated).columnMapping).toEqual([
        { column: 'name', variable: 'name' },
      ]);
    });

    // Only a column that the file has gave a position in schema 8.
    it('counts no column that only a setting names, and removes the setting', () => {
      const document = schema8();
      stageNamed(document, 'roster').searchOptions = {
        fuzziness: 0.5,
        matchProperties: ['layoutPosition', 'name'],
      };
      const migrated = migrate(document, {
        roster: textColumns('LayoutPosition'),
      });
      expect(roster(migrated).searchOptions).toEqual({
        fuzziness: 0.5,
        matchProperties: ['name'],
      });
      expect(
        recordAt(migrated, ['codebook', 'node', 'person']),
      ).not.toHaveProperty('rosterLayoutNames');
    });

    /**
     * The fixture with a second layout attribute, `spot`, whose name is the
     * key of `layoutPosition`.
     */
    const withSpot = () => {
      const document = schema8();
      recordAt(document, ['codebook', 'node', 'person', 'variables']).spot = {
        name: 'layoutPosition',
        type: 'layout',
      };
      return document;
    };

    it('refuses a data file in which one name gives positions in two layout attributes, as the ID of one and the name of the other', () => {
      expect(
        refusalOf(withSpot(), {
          roster: textColumns('layoutPosition', 'layoutPosition_x'),
        }),
      ).toEqual({
        kind: 'layoutNameClash',
        name: 'layoutPosition',
        idLayout: 'LayoutPosition',
        nameLayout: 'layoutPosition',
        columns: [
          {
            file: 'roster.csv',
            columns: ['layoutPosition', 'layoutPosition_x'],
          },
        ],
      });
    });

    it('refuses two data files of one node type that give positions in two layout attributes by one name', () => {
      const document = withSpot();
      recordAt(document, ['assetManifest']).places = {
        id: 'places',
        type: 'network',
        name: 'places.csv',
        source: 'places.csv',
      };
      const [, panel] = valueAt(stageOfType(document, 'NameGenerator'), [
        'panels',
      ]) as Record<string, unknown>[];
      if (panel === undefined) throw new Error('No panel');
      panel.dataSource = 'places';

      // The side panel, which reads `places`, comes first.
      expect(
        refusalOf(document, {
          places: textColumns('layoutPosition_x', 'layoutPosition_y'),
          roster: textColumns('layoutPosition'),
        }),
      ).toEqual({
        kind: 'layoutNameClash',
        name: 'layoutPosition',
        idLayout: 'LayoutPosition',
        nameLayout: 'layoutPosition',
        columns: [
          {
            file: 'places.csv',
            columns: ['layoutPosition_x', 'layoutPosition_y'],
          },
          { file: 'roster.csv', columns: ['layoutPosition'] },
        ],
      });
    });

    it('migrates two data files of one node type that name one layout attribute in the same way', () => {
      const document = withSpot();
      expect(() =>
        migrate(document, { roster: textColumns('layoutPosition_x') }),
      ).not.toThrow();
    });
  });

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

    it('maps the column that each rule reads, even when the file has none of them', () => {
      const protocol = filtered(
        {
          name: { name: 'Name', type: 'text' },
          age: { name: 'Age', type: 'number' },
        },
        [rule('name'), rule('age')],
      );
      mapDataFileColumns(protocol, { file: [] });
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
      mapDataFileColumns(only, { file: [] });
      expect(panels(only)).toEqual([
        { dataSource: 'file', columnMapping: [] },
        { dataSource: 'existing' },
      ]);
    });

    it('leaves a rule about an attribute that the codebook does not have for validation to report', () => {
      const protocol = filtered({}, [rule('missing')]);
      mapDataFileColumns(protocol, { file: [] });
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

  it('refuses the migration when a stage reads a file that could not be read, rather than guessing the type of its columns', async () => {
    const protocol = protocolReading([
      { file: 'first', place: 'roster' },
      { file: 'second', place: 'roster', sortBy: 'Age' },
    ]);
    const columns = {
      ...(await readFiles({ first: 'Age\n42\n' })),
      second: { failure: 'unreadable' },
    };
    expect(() => mapDataFileColumns(protocol, columns)).toThrow(
      expect.objectContaining({
        problem: {
          kind: 'unreadable',
          file: 'second',
          place: { kind: 'stage', stage: '' },
        },
      }),
    );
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

// The network exporter writes a categorical attribute to a CSV file as one
// column for each option, such as `Category_friend`, holding true or false.
// Schema 8 read such columns back as the attribute's answer.
describe('columns that gave the options of a categorical attribute in schema 8', () => {
  type Entry = { column: string; variable: string; option?: string | number };

  /**
   * The complete fixture, whose roster reads `roster.csv` for the node type
   * `person`, with its `category` attribute ("Category", options `friend` and
   * `family`), migrated by a host that read `csv` as the roster's file.
   */
  const migrateWithRoster = async (
    csv: string,
    prepare: (document: Record<string, unknown>) => void = () => undefined,
  ) => {
    const document = schema8();
    prepare(document);
    const source = valueAt(document, ['assetManifest', 'roster', 'source']);
    const dataFileColumns = await collectDataFileColumns(document, [
      { id: 'roster', name: String(source), data: csv },
    ]);
    return migrate(document, dataFileColumns);
  };

  const mappingOf = (stage: Record<string, unknown>) =>
    stage.columnMapping as Entry[];

  /** The answer that the mapping gives `category` for one row. */
  const categoryAnswer = (
    migrated: unknown,
    row: Record<string, string>,
    kind: 'csv' | 'json' = 'csv',
  ) =>
    dataFileOptionColumnsAnswer(
      recordAt(personVariables(migrated), ['category']) as {
        type: string;
        options: { value: string | number }[];
      },
      mappingOf(roster(migrated)).flatMap(({ column, variable, option }) =>
        variable === 'category' && option !== undefined
          ? [{ option, value: row[column] }]
          : [],
      ),
      kind,
    );

  it('maps each such column of the complete fixture to its option, and the roster reads Category as the options whose columns are true', async () => {
    const migrated = await migrateWithRoster(
      'name,Category_friend,Category_family\nAda,true,false\nBo,FALSE,True\nCy,,\n',
    );

    const mapping = [
      { column: 'name', variable: 'name' },
      { column: 'Category_friend', variable: 'category', option: 'friend' },
      { column: 'Category_family', variable: 'category', option: 'family' },
    ];
    expect(mappingOf(roster(migrated))).toEqual(mapping);
    expect(mappingOf(externalPanel(migrated))).toEqual(mapping);
    // No attribute is created for either column.
    expect(
      Object.values(personVariables(migrated)).filter(
        (variable) =>
          isRecord(variable) &&
          typeof variable.name === 'string' &&
          variable.name.startsWith('Category_'),
      ),
    ).toEqual([]);

    expect(
      categoryAnswer(migrated, {
        Category_friend: 'true',
        Category_family: 'false',
      }),
    ).toEqual(['friend']);
    expect(
      categoryAnswer(migrated, {
        Category_friend: 'FALSE',
        Category_family: 'True',
      }),
    ).toEqual(['family']);
    expect(
      categoryAnswer(migrated, { Category_friend: '', Category_family: '' }),
    ).toBeUndefined();
  });

  it('gives the options in the order of the attribute, each once, whatever the order of the columns', async () => {
    const migrated = await migrateWithRoster(
      'Category_family,Category_friend\ntrue,true\n',
    );
    expect(
      categoryAnswer(migrated, {
        Category_family: 'true',
        Category_friend: 'true',
      }),
    ).toEqual(['friend', 'family']);
  });

  it('follows the codebook ids that the migration gives, and the result validates', async () => {
    const document = schema8();
    const dataFileColumns = await collectDataFileColumns(document, [
      {
        id: 'roster',
        name: 'roster.csv',
        data: 'name,Category_friend\nAda,true\n',
      },
    ]);
    const migrated = migrateProtocol(document, 9, {
      suppliedAssetIds: everyFile(document),
      dataFileColumns,
    });
    expect(ProtocolSchemaV9.safeParse(migrated).success).toBe(true);
    const [, entry] = mappingOf(roster(migrated));
    expect(entry).toEqual({
      column: 'Category_friend',
      variable: expect.toSatisfy(isVariableId),
      option: 'friend',
    });
  });

  it.each([
    ['the name of the attribute', 'Category_friend'],
    ['the key of the attribute', 'category_friend'],
    ['option text that an option was renamed from', 'Category_friend '],
  ])('reads a column by %s', async (_case, heading) => {
    const migrated = await migrateWithRoster(
      `name,${JSON.stringify(heading)}\nAda,true\n`,
    );
    expect(mappingOf(roster(migrated))).toContainEqual({
      column: heading,
      variable: 'category',
      option: 'friend',
    });
  });

  it('reads option text spelled decomposed as the option', async () => {
    const heading = 'Category_cafe\u0301';
    const migrated = await migrateWithRoster(
      `name,${heading}\nAda,true\n`,
      (document) => {
        const category = recordAt(document, [
          'codebook',
          'node',
          'person',
          'variables',
          'category',
        ]);
        (category.options as unknown[]).push({
          label: 'Café',
          value: 'caf\u00E9',
        });
      },
    );
    expect(mappingOf(roster(migrated))).toContainEqual({
      column: heading,
      variable: 'category',
      option: 'caf\u00E9',
    });
  });

  it('reads an option of an attribute whose name or option contains an underscore, trying each underscore', async () => {
    const migrated = await migrateWithRoster(
      'name,Close_kin_best_friend\nAda,true\n',
      (document) => {
        const variables = recordAt(document, [
          'codebook',
          'node',
          'person',
          'variables',
        ]);
        variables.closeKin = {
          name: 'Close_kin',
          type: 'categorical',
          options: [
            { label: 'Best friend', value: 'best_friend' },
            { label: 'Cousin', value: 'cousin' },
          ],
        };
      },
    );
    expect(mappingOf(roster(migrated))).toContainEqual({
      column: 'Close_kin_best_friend',
      variable: 'closeKin',
      option: 'best_friend',
    });
  });

  // Schema 8 read a key only up to the first underscore of the heading, so it
  // read no option of the attribute whose key is `close_kin`. The migration
  // tries every underscore, as Architect does (`optionColumnTarget`).
  it('reads an option by the key of an attribute that contains an underscore', async () => {
    const migrated = await migrateWithRoster(
      'name,close_kin_cousin\nAda,true\n',
      (document) => {
        const variables = recordAt(document, [
          'codebook',
          'node',
          'person',
          'variables',
        ]);
        variables.close_kin = {
          name: 'Kinship',
          type: 'categorical',
          options: [
            { label: 'Best friend', value: 'best_friend' },
            { label: 'Cousin', value: 'cousin' },
          ],
        };
      },
    );
    expect(mappingOf(roster(migrated))).toContainEqual({
      column: 'close_kin_cousin',
      variable: 'close_kin',
      option: 'cousin',
    });
  });

  it('reads no such column of a JSON network, as schema 8 kept its attribute as it was', async () => {
    const migrated = await migrateWithRoster(
      JSON.stringify({
        nodes: [{ attributes: { name: 'Ada', Category_friend: true } }],
      }),
      (document) => {
        recordAt(document, ['assetManifest', 'roster']).source = 'roster.json';
      },
    );
    const entry = mappingOf(roster(migrated)).find(
      ({ column }) => column === 'Category_friend',
    );
    expect(entry).toEqual({
      column: 'Category_friend',
      variable: expect.not.stringMatching(/^category$/),
    });
    expect(personVariables(migrated)[String(entry?.variable)]).toMatchObject({
      name: 'Category_friend',
    });
  });

  // Schema 8 selected the text as if it were an option; schema 9 stores only
  // the attribute's options, so the column keeps its values in an attribute
  // of its own, as any column that matches no attribute does.
  it('gives a column whose option text names no option an attribute of its own', async () => {
    const migrated = await migrateWithRoster('name,Category_enemy\nAda,true\n');
    const entry = mappingOf(roster(migrated)).find(
      ({ column }) => column === 'Category_enemy',
    );
    expect(entry?.option).toBeUndefined();
    expect(personVariables(migrated)[String(entry?.variable)]).toEqual({
      name: 'Category_enemy',
      type: 'text',
    });
  });

  // Schema 8 read a heading that ends in `_x` or `_y` as a coordinate.
  it.each(['Category_x', 'category_x'])(
    'reads no option whose value is x or y, in %s',
    async (heading) => {
      const migrated = await migrateWithRoster(
        `name,${heading}\nAda,true\n`,
        (document) => {
          const category = recordAt(document, [
            'codebook',
            'node',
            'person',
            'variables',
            'category',
          ]);
          (category.options as unknown[]).push({ label: 'X', value: 'x' });
        },
      );
      const entry = mappingOf(roster(migrated)).find(
        ({ column }) => column === heading,
      );
      expect(entry?.option).toBeUndefined();
      expect(entry?.variable).not.toBe('category');
    },
  );

  const personVariablesOf = (document: Record<string, unknown>) =>
    recordAt(document, ['codebook', 'node', 'person', 'variables']);

  /** The entry of the roster's mapping for `heading`. */
  const entryFor = (migrated: unknown, heading: string) =>
    mappingOf(roster(migrated)).find(({ column }) => column === heading);

  // Schema 8 read `Status_on_x` as the `_x` coordinate of the attribute named
  // `Status_on` before it looked for an option, and stored the cell as it was.
  it('reads no option from a heading that ends in _x or _y after the name of an attribute of any type', async () => {
    const migrated = await migrateWithRoster(
      'name,Status_on_x\nAda,true\n',
      (document) => {
        const variables = personVariablesOf(document);
        variables.statusOn = { name: 'Status_on', type: 'text' };
        variables.status = {
          name: 'Status',
          type: 'categorical',
          options: [
            { label: 'On', value: 'on_x' },
            { label: 'Off', value: 'off' },
          ],
        };
      },
    );
    const entry = entryFor(migrated, 'Status_on_x');
    expect(entry?.option).toBeUndefined();
    expect(entry?.variable).not.toBe('status');
  });

  // The heading `Category_x ` does not end in `_x`, so schema 8 read it as the
  // option `x `, which the migration renames to `x`.
  it('reads an option x that a heading spells with a space after it', async () => {
    const heading = 'Category_x ';
    const migrated = await migrateWithRoster(
      `name,${JSON.stringify(heading)}\nAda,true\n`,
      (document) => {
        const category = recordAt(personVariablesOf(document), ['category']);
        (category.options as unknown[]).push({ label: 'X', value: 'x ' });
      },
    );
    expect(entryFor(migrated, heading)).toEqual({
      column: heading,
      variable: 'category',
      option: 'x',
    });
  });

  // Schema 8 renamed `Rank_top_tier` for the option `top_tier` of the ordinal
  // attribute "Rank", the first attribute that the heading names with one of
  // its options, and stored the cell as it was.
  it('reads no option when the first attribute that the heading names with one of its options is not categorical', async () => {
    const migrated = await migrateWithRoster(
      'name,Rank_top_tier\nAda,true\n',
      (document) => {
        const variables = personVariablesOf(document);
        variables.rank = {
          name: 'Rank',
          type: 'ordinal',
          options: [
            { label: 'Top tier', value: 'top_tier' },
            { label: 'Low tier', value: 'low_tier' },
          ],
        };
        variables.rankTop = {
          name: 'Rank_top',
          type: 'categorical',
          options: [
            { label: 'Tier', value: 'tier' },
            { label: 'Rung', value: 'rung' },
          ],
        };
      },
    );
    const entry = entryFor(migrated, 'Rank_top_tier');
    expect(entry?.option).toBeUndefined();
    expect(entry?.variable).not.toBe('rankTop');
  });

  it('matches a heading that is the name of an attribute before reading it as an option', async () => {
    const migrated = await migrateWithRoster(
      'name,Category_friend\nAda,yes\n',
      (document) => {
        recordAt(document, ['codebook', 'node', 'person', 'variables']).cf = {
          name: 'Category_friend',
          type: 'text',
        };
      },
    );
    expect(mappingOf(roster(migrated))).toContainEqual({
      column: 'Category_friend',
      variable: 'cf',
    });
  });

  // Schema 9 encrypts only text attributes, so a protocol with an encrypted
  // categorical attribute does not migrate; the rule is still that no column
  // is mapped to an encrypted attribute.
  it('leaves a column for an option of an encrypted attribute unmapped, as the file is stored without encryption', () => {
    const protocol = {
      assetManifest: { file: { id: 'file', source: 'file.csv' } },
      codebook: {
        node: {
          person: {
            name: 'Person',
            variables: {
              category: {
                name: 'Category',
                type: 'categorical',
                encrypted: true,
                options: [
                  { label: 'Friend', value: 'friend' },
                  { label: 'Family', value: 'family' },
                ],
              },
            },
          },
        },
      },
      stages: [
        {
          type: 'NameGeneratorRoster',
          subject: { entity: 'node', type: 'person' },
          dataSource: 'file',
        },
      ],
    };
    mapDataFileColumns(protocol, { file: textColumns('Category_friend') });
    expect(valueAt(protocol, ['stages', 0, 'columnMapping'])).toEqual([]);
  });

  it('maps a column of the file that matches the whole attribute, and gives the columns of its options attributes of their own', async () => {
    const migrated = await migrateWithRoster(
      'name,Category,Category_friend\nAda,"[""friend""]",true\n',
    );
    const mapping = mappingOf(roster(migrated));
    expect(mapping).toContainEqual({
      column: 'Category',
      variable: 'category',
    });
    const entry = mapping.find(({ column }) => column === 'Category_friend');
    expect(entry?.option).toBeUndefined();
    expect(entry?.variable).not.toBe('category');
  });

  it('maps the first column for an option, and gives a later one an attribute of its own', async () => {
    const migrated = await migrateWithRoster(
      'name,Category_friend,category_friend\nAda,true,false\n',
    );
    const mapping = mappingOf(roster(migrated));
    expect(mapping).toContainEqual({
      column: 'Category_friend',
      variable: 'category',
      option: 'friend',
    });
    const later = mapping.find(({ column }) => column === 'category_friend');
    expect(later?.option).toBeUndefined();
    expect(later?.variable).not.toBe('category');
  });

  it('removes an attribute that is not a Text or Number attribute from the roster’s search, and a search that is left with nothing', async () => {
    const csv = 'name,Category,joined\nAda,friend,2020-01-02\n';
    const searchedBy = async (matchProperties: string[]) =>
      roster(
        await migrateWithRoster(csv, (document) => {
          stageNamed(document, 'roster').searchOptions = {
            fuzziness: 0.5,
            matchProperties,
          };
        }),
      );

    const mixed = await searchedBy(['name', 'Category', 'joined']);
    expect(valueAt(mixed, ['searchOptions', 'matchProperties'])).toEqual([
      mappingOf(mixed).find(({ column }) => column === 'name')?.variable,
    ]);
    expect(
      (await searchedBy(['Category', 'joined'])).searchOptions,
    ).toBeUndefined();
  });

  it('points a roster setting that names the attribute at it without mapping the missing column, and removes a setting that names an option column', async () => {
    const migrated = await migrateWithRoster(
      'name,Category_friend,Category_family\nAda,true,false\n',
      (document) => {
        const stage = stageNamed(document, 'roster');
        stage.cardOptions = {
          additionalProperties: [
            { label: 'Category', variable: 'Category' },
            { label: 'Friend', variable: 'Category_friend' },
          ],
        };
        stage.searchOptions = {
          fuzziness: 0.5,
          matchProperties: ['Category_family'],
        };
      },
    );
    const migratedRoster = roster(migrated);
    expect(mappingOf(migratedRoster).map(({ column }) => column)).toEqual([
      'name',
      'Category_friend',
      'Category_family',
    ]);
    expect(
      valueAt(migratedRoster, ['cardOptions', 'additionalProperties']),
    ).toEqual([expect.objectContaining({ variable: 'category' })]);
    expect(migratedRoster.searchOptions).toBeUndefined();
  });

  it("keeps a side panel's filter rule about the attribute, which the columns of its options store", async () => {
    const migrated = await migrateWithRoster(
      'name,Category_friend\nAda,true\n',
      (document) => {
        const panels = valueAt(stageNamed(document, 'nameGenerator'), [
          'panels',
        ]) as Record<string, unknown>[];
        const panel = panels.find(({ dataSource }) => dataSource === 'roster');
        if (panel === undefined) throw new Error('No roster panel');
        panel.filter = {
          join: 'AND',
          rules: [
            {
              id: 'rule-category',
              type: 'node',
              options: {
                type: 'person',
                attribute: 'category',
                operator: 'INCLUDES',
                value: ['friend'],
              },
            },
          ],
        };
      },
    );
    const panel = externalPanel(migrated);
    expect(mappingOf(panel)).toEqual([
      { column: 'name', variable: 'name' },
      { column: 'Category_friend', variable: 'category', option: 'friend' },
    ]);
    expect(valueAt(panel, ['filter', 'rules', 0, 'options', 'attribute'])).toBe(
      'category',
    );
  });
});
