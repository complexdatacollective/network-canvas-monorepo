import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  collectMigrationResources,
  type Codebook,
  type Filter,
  type FormField,
  migrateProtocol,
  type NodeDefinition,
  type Panel,
  type Stage,
} from '@codaco/protocol-validation';
import {
  formOf,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import {
  collectRosterExternalData,
  filterExternalPanelNodes,
  parseExternalNetworkAsset,
  type ResolvedRosterAsset,
  type ResolveRosterAsset,
} from '../rosterData';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const AGE = testVariableId('age');
const CAFE = testVariableId('cafe');
const CLOSENESS = testVariableId('closeness');
const DOTTED = testVariableId('dotted');
const NAME = testVariableId('name');
const PLACE_NAME = testVariableId('place-name');
const ROLE = testVariableId('role');
const PROTO = testVariableId('proto');

/** A stage's own words, in the protocol's only language. */
const localized = (text: string) => ({ en: text });

const PEOPLE_CSV = 'Name,Age\nAda,36\nGrace,45\nAlan,41\n';
const PLACES_CSV = 'Name\nOffice\nHome\n';
// Header row only: a roster asset that resolves and parses but has no rows.
const EMPTY_CSV = 'Name,Age\n';

const codebook: Codebook = {
  node: {
    [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [NAME]: { name: 'Name', type: 'text' },
        [AGE]: { name: 'Age', type: 'number' },
        [ROLE]: {
          name: 'Role',
          type: 'categorical',
          options: [
            { id: testId('lead'), label: { en: 'Lead' }, value: 'lead' },
          ],
        },
      },
    }),
    [PLACE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Place',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: {
        [PLACE_NAME]: { name: 'Name', type: 'text' },
      },
    }),
  },
};

/** The columns of PEOPLE_CSV, each stored in the person attribute of its name. */
const PEOPLE_MAPPING = [
  { column: 'Name', variable: asEntityAttributeReference(NAME) },
  { column: 'Age', variable: asEntityAttributeReference(AGE) },
];

/** The Name column, stored in the place's name attribute. */
const PLACES_MAPPING = [
  { column: 'Name', variable: asEntityAttributeReference(PLACE_NAME) },
];

const nameField: FormField = {
  id: testId('field-name'),
  variable: asEntityAttributeReference(NAME),
  prompt: { en: 'Name' },
};

function rosterStage(
  id: string,
  dataSource: string,
  columnMapping = PEOPLE_MAPPING,
): Stage {
  return {
    id: testId(id),
    label: { en: 'Roster' },
    type: 'NameGeneratorRoster',
    allAddedNotice: { en: 'There is nothing left to add from this list.' },
    panelTitle: { en: 'Available to add' },
    subject: { entity: 'node', types: [PERSON] },
    dataSource,
    columnMapping,
    prompts: [{ id: testId(`${id}-p1`), text: { en: 'Pick people' } }],
  };
}

function nameGeneratorStage(
  id: string,
  panels: Panel[],
  subjectType = PERSON,
): Stage {
  return {
    id: testId(id),
    label: { en: 'Name Generator' },
    type: 'NameGenerator',
    form: { title: { en: 'Add people' }, ...formOf([nameField]) },
    subject: { entity: 'node', types: [subjectType] },
    panels,
    prompts: [{ id: testId(`${id}-p1`), text: { en: 'Add people' } }],
  };
}

const ageFilter: Filter = {
  join: 'AND',
  rules: [
    {
      id: testId('r1'),
      type: 'node',
      options: {
        type: PERSON,
        attribute: asEntityAttributeReference(AGE),
        operator: 'GREATER_THAN',
        value: 40,
      },
    },
  ],
};

// Keeps nobody: no roster person is older than 200.
const impossibleAgeFilter: Filter = {
  join: 'AND',
  rules: [
    {
      id: testId('r1'),
      type: 'node',
      options: {
        type: PERSON,
        attribute: asEntityAttributeReference(AGE),
        operator: 'GREATER_THAN',
        value: 200,
      },
    },
  ],
};

// Maps stub URLs to CSV bodies so the stubbed `fetch` can serve distinct
// content per asset without a real network.
function stubFetch(bodiesByUrl: Record<string, string>) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === 'stub://broken') {
        return Promise.reject(new Error('unreachable'));
      }
      const body = bodiesByUrl[url];
      if (body === undefined) {
        return Promise.reject(new Error(`no stub body for ${url}`));
      }
      return Promise.resolve(new Response(body));
    }),
  );
}

function resolved(
  assetId: string,
  overrides?: Partial<ResolvedRosterAsset>,
): ResolvedRosterAsset {
  return {
    url: `stub://${assetId}`,
    sourceFileName: `${assetId}.csv`,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseExternalNetworkAsset', () => {
  const parse = (
    body: string,
    columnMapping: { column: string; variable: string }[] | undefined,
    rosterCodebook: Codebook = codebook,
  ) => {
    stubFetch({ 'stub://roster': body });

    return parseExternalNetworkAsset({
      sourceFileName: 'roster.csv',
      url: 'stub://roster',
      codebook: rosterCodebook,
      subject: { entity: 'node', type: PERSON },
      columnMapping,
    });
  };

  it('stores each mapped column under its attribute, typed by the attribute', async () => {
    const [node] = await parse('Full Name,Years\nAda Lovelace,36\n', [
      { column: 'Full Name', variable: NAME },
      { column: 'Years', variable: AGE },
    ]);

    expect(node?.[entityAttributesProperty]).toEqual({
      [NAME]: 'Ada Lovelace',
      [AGE]: 36,
    });
  });

  // An exported file names a layout's columns `<layout name>_x` and
  // `<layout name>_y`; read back, they are one position in that layout.
  it('reads the two columns of a layout as one position in it', async () => {
    const MAP = testVariableId('map');

    const [node] = await parse(
      'Name,map_x,map_y\nAda,0.25,0.75\n',
      [{ column: 'Name', variable: NAME }],
      { ...codebook, layouts: { [MAP]: { name: 'map' } } },
    );

    expect(node?.[entityAttributesProperty]).toEqual({
      [NAME]: 'Ada',
      [MAP]: { x: 0.25, y: 0.75 },
    });
  });

  // A schema 8 JSON roster gives a position as one attribute named after the
  // layout variable, which the schema 9 migration moves into the layouts.
  it('reads a JSON attribute named after a layout as a position in it', async () => {
    const MAP = testVariableId('map');
    stubFetch({
      'stub://roster': JSON.stringify({
        nodes: [
          {
            [entityAttributesProperty]: {
              Name: 'Ada',
              map: { x: 0.2, y: 0.3 },
            },
          },
        ],
      }),
    });

    const [node] = await parseExternalNetworkAsset({
      sourceFileName: 'roster.json',
      url: 'stub://roster',
      codebook: { ...codebook, layouts: { [MAP]: { name: 'map' } } },
      subject: { entity: 'node', type: PERSON },
      columnMapping: [{ column: 'Name', variable: NAME }],
    });

    expect(node?.[entityAttributesProperty]).toEqual({
      [NAME]: 'Ada',
      [MAP]: { x: 0.2, y: 0.3 },
    });
  });

  it('keeps a column named like a position column for the attribute it is mapped to', async () => {
    const MAP = testVariableId('map');
    const MAP_X = testVariableId('map-x');
    const person = codebook.node?.[PERSON];
    if (person === undefined) throw new Error('The codebook has no person');

    const [node] = await parse(
      'Name,map_x,map_y\nAda,0.25,0.75\n',
      [
        { column: 'Name', variable: NAME },
        { column: 'map_x', variable: MAP_X },
      ],
      {
        ...codebook,
        layouts: { [MAP]: { name: 'map' } },
        node: {
          ...codebook.node,
          [PERSON]: {
            ...person,
            variables: {
              ...person.variables,
              [MAP_X]: { name: 'map_x', type: 'text' },
            },
          },
        },
      },
    );

    expect(node?.[entityAttributesProperty]).toEqual({
      [NAME]: 'Ada',
      [MAP_X]: '0.25',
    });
  });

  it('stores no column that the mapping does not name, even one named after an attribute', async () => {
    const [node] = await parse('Name,Age,Nickname\nAda,36,Countess\n', [
      { column: 'Name', variable: NAME },
    ]);

    expect(node?.[entityAttributesProperty]).toEqual({ [NAME]: 'Ada' });
  });

  it('stores no column without a mapping', async () => {
    const [node] = await parse('Name,Age\nAda,36\n', undefined);

    expect(node?.[entityAttributesProperty]).toEqual({});
  });

  // A value that its attribute cannot store is left out, as a blank cell is,
  // so one bad cell never stops the roster from loading.
  it('leaves out a malformed number in a column mapped to a number attribute, and keeps the row', async () => {
    const [node] = await parse('Name,Age\nAda,not-a-number\n', PEOPLE_MAPPING);

    expect(node?.[entityAttributesProperty]).toEqual({ [NAME]: 'Ada' });
  });

  it('leaves out an arbitrary object in a column mapped to a categorical attribute, and keeps an option', async () => {
    const nodes = await parse(
      'Name,Role\nAda,"{""unexpected"":true}"\nGrace,lead\n',
      [
        { column: 'Name', variable: NAME },
        { column: 'Role', variable: ROLE },
      ],
    );

    expect(nodes.map((node) => node[entityAttributesProperty])).toEqual([
      { [NAME]: 'Ada' },
      // A categorical answer is a list of options, as it is during the
      // interview, so a cell naming one option is a list of that option.
      { [NAME]: 'Grace', [ROLE]: ['lead'] },
    ]);
  });

  it('leaves out an arbitrary object in a column that gives a position, and keeps a position', async () => {
    const POSITION = testVariableId('position');
    const nodes = await parse(
      'Name,Position\nAda,"{""unexpected"":true}"\nGrace,"{""x"":0.5,""y"":0.25}"\n',
      [{ column: 'Name', variable: NAME }],
      { ...codebook, layouts: { [POSITION]: { name: 'Position' } } },
    );

    expect(nodes.map((node) => node[entityAttributesProperty])).toEqual([
      { [NAME]: 'Ada' },
      { [NAME]: 'Grace', [POSITION]: { x: 0.5, y: 0.25 } },
    ]);
  });

  describe('with names a researcher may now choose', () => {
    const unrestrictedCodebook: Codebook = {
      node: {
        [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [NAME]: {
              name: 'Full name',
              type: 'text',
            },
            [AGE]: { name: '年龄', type: 'number' },
            [CAFE]: { name: 'Café', type: 'text' },
            [DOTTED]: { name: 'a.b', type: 'text' },
            [PROTO]: { name: '__proto__', type: 'text' },
            [CLOSENESS]: {
              name: 'Closeness',
              type: 'categorical',
              options: [
                {
                  id: testId('rosterData option 1'),
                  label: { en: 'Close friend' },
                  value: 'close friend',
                },
                {
                  id: testId('rosterData option 2'),
                  label: { en: 'Colleague' },
                  value: '同事',
                },
                {
                  id: testId('rosterData option 3'),
                  label: { en: 'Null' },
                  value: 'null',
                },
                {
                  id: testId('rosterData option 4'),
                  label: { en: 'One' },
                  value: 1,
                },
              ],
            },
          },
        }),
      },
    };

    it('stores columns whose headings contain spaces, other scripts, dots and decomposed letters', async () => {
      const nodes = await parse(
        ['Full name,年龄,Café,a.b', 'Ada Lovelace,36,espresso,dotted', ''].join(
          '\n',
        ),
        [
          { column: 'Full name', variable: NAME },
          { column: '年龄', variable: AGE },
          { column: 'Café', variable: CAFE },
          { column: 'a.b', variable: DOTTED },
        ],
        unrestrictedCodebook,
      );

      expect(nodes.map((node) => node[entityAttributesProperty])).toEqual([
        {
          [NAME]: 'Ada Lovelace',
          [AGE]: 36,
          [CAFE]: 'espresso',
          [DOTTED]: 'dotted',
        },
      ]);
    });

    it("reads a categorical column's answers as the codebook option values", async () => {
      const nodes = await parse(
        [
          'Closeness',
          '"[""close friend"",""同事"",""null""]"',
          '"[1]"',
          '',
        ].join('\n'),
        [{ column: 'Closeness', variable: CLOSENESS }],
        unrestrictedCodebook,
      );

      expect(nodes.map((node) => node[entityAttributesProperty])).toEqual([
        { [CLOSENESS]: ['close friend', '同事', 'null'] },
        { [CLOSENESS]: [1] },
      ]);
    });

    it('stores a column called __proto__ in the attribute it is mapped to', async () => {
      const [node] = await parse(
        'Full name,__proto__\nAda,payload\n',
        [
          { column: 'Full name', variable: NAME },
          { column: '__proto__', variable: PROTO },
        ],
        unrestrictedCodebook,
      );

      expect(node?.[entityAttributesProperty]).toEqual({
        [NAME]: 'Ada',
        [PROTO]: 'payload',
      });
    });

    it('does not let an unmapped __proto__ column reach the prototype of the attributes', async () => {
      const [node] = await parse(
        'Full name,__proto__\nAda,payload\n',
        [{ column: 'Full name', variable: NAME }],
        unrestrictedCodebook,
      );
      const attributes = node?.[entityAttributesProperty];

      expect(Object.getPrototypeOf(attributes)).toBe(Object.prototype);
      expect(attributes).toEqual({ [NAME]: 'Ada' });
    });
  });
});

// Two node types of a schema 8 protocol each had a layout variable called
// `Position`. Schema 9 layout names are unique, so the migration renames the
// second layout `Position_Place`, and a roster file written for the schema 8
// protocol still names it `Position`.
describe('a roster written for a schema 8 protocol', () => {
  const PERSON_SPOT = testVariableId('person-spot');
  const PLACE_SPOT = testVariableId('place-spot');
  const nodeType = (
    name: string,
    nameId: string,
    spotId: string,
    color: string,
  ) => ({
    name,
    color,
    shape: { default: 'circle' },
    variables: {
      [nameId]: { name: 'Name', type: 'text', component: 'Text' },
      [spotId]: { name: 'Position', type: 'layout' },
    },
  });
  const stages = (type: string, spot: string) => [
    {
      id: testId(`${type} names`),
      type: 'NameGenerator',
      label: 'Names',
      subject: { entity: 'node', type },
      form: {
        title: 'Add',
        fields: [
          {
            id: testId(`${type} name field`),
            variable: type === PERSON ? NAME : PLACE_NAME,
            prompt: 'Name',
          },
        ],
      },
      prompts: [{ id: testId(`${type} names prompt`), text: 'Who?' }],
    },
    {
      id: testId(`${type} map`),
      type: 'Sociogram',
      label: 'Map',
      subject: { entity: 'node', type },
      background: { concentricCircles: 4 },
      prompts: [
        {
          id: testId(`${type} map prompt`),
          text: 'Place them',
          layout: { layoutVariable: spot },
        },
      ],
    },
  ];
  const migrated = migrateProtocol(
    {
      name: 'Places',
      schemaVersion: 8,
      codebook: {
        node: {
          [PERSON]: nodeType('Person', NAME, PERSON_SPOT, 'node-color-seq-1'),
          [PLACE]: nodeType(
            'Place',
            PLACE_NAME,
            PLACE_SPOT,
            'node-color-seq-2',
          ),
        },
        edge: {},
        ego: { variables: {} },
      },
      assetManifest: {},
      stages: [...stages(PERSON, PERSON_SPOT), ...stages(PLACE, PLACE_SPOT)],
    },
    9,
  );

  // The Name column is mapped; a layout's columns are read by its name.
  const parse = (sourceFileName: string, type: string) =>
    parseExternalNetworkAsset({
      sourceFileName,
      url: 'stub://roster',
      codebook: migrated.codebook,
      subject: { entity: 'node', type },
      columnMapping: [
        { column: 'Name', variable: type === PERSON ? NAME : PLACE_NAME },
      ],
    });

  it('migrates to two layouts, the second renamed', () => {
    expect(migrated.codebook.layouts).toEqual({
      [PERSON_SPOT]: { name: 'Position' },
      [PLACE_SPOT]: { name: 'Position_Place' },
    });
  });

  it.each([
    ['the first node type', PERSON, NAME, PERSON_SPOT],
    ['the second node type', PLACE, PLACE_NAME, PLACE_SPOT],
  ])(
    'reads the Position_x and Position_y columns of a CSV roster for %s as a position in its own layout',
    async (_label, type, nameId, spotId) => {
      stubFetch({
        'stub://roster': 'Name,Position_x,Position_y\nAda,0.25,0.75\n',
      });

      const [node] = await parse('roster.csv', type);

      expect(node?.[entityAttributesProperty]).toEqual({
        [nameId]: 'Ada',
        [spotId]: { x: 0.25, y: 0.75 },
      });
    },
  );

  it.each([
    ['the first node type', PERSON, NAME, PERSON_SPOT],
    ['the second node type', PLACE, PLACE_NAME, PLACE_SPOT],
  ])(
    'reads the Position attribute of a JSON roster for %s as a position in its own layout',
    async (_label, type, nameId, spotId) => {
      stubFetch({
        'stub://roster': JSON.stringify({
          nodes: [
            {
              [entityAttributesProperty]: {
                Name: 'Ada',
                Position: { x: 0.2, y: 0.3 },
              },
            },
          ],
        }),
      });

      const [node] = await parse('roster.json', type);

      expect(node?.[entityAttributesProperty]).toEqual({
        [nameId]: 'Ada',
        [spotId]: { x: 0.2, y: 0.3 },
      });
    },
  );
});

// Schema 8 read a data file's columns as a layout's position by the layout
// variable of the stage's node type (`getParentKeyByNameValue`, then the
// `layout_x` and `layout_y` column types): a column named after the
// variable's name or id gave the whole position, and a CSV column named
// `<name>_x`, `<name>_y`, `<id>_x` or `<id>_y` gave one coordinate. Names were
// compared in NFC and with their case. After the 8 to 9 migration, which maps
// the file's columns from what the host could read of it, the interview must
// still read every one of those columns as the same position, and every other
// column as the attribute it was.
describe('a data file of a schema 8 protocol, read after the migration', () => {
  const SPOT = testVariableId('v8 spot');
  const HOME = testVariableId('v8 home');
  const PERSON_NAME = testVariableId('v8 person name');
  const PLACE_NAME_V8 = testVariableId('v8 place name');
  const PLACE_SPOT = testVariableId('v8 place spot');
  const THING = testTypeId('v8 thing');
  const THING_NAME = testVariableId('v8 thing name');
  const THING_POSITION = testVariableId('v8 thing position');

  type V8Variables = Record<string, Record<string, unknown>>;
  const v8Type = (name: string, color: string, variables: V8Variables) => ({
    name,
    color,
    shape: { default: 'circle' },
    variables,
  });
  const person = (variables: V8Variables = {}) =>
    v8Type('Person', 'node-color-seq-1', {
      [PERSON_NAME]: { name: 'Name', type: 'text', component: 'Text' },
      [SPOT]: { name: 'Position', type: 'layout' },
      ...variables,
    });

  type Case = Readonly<{
    types: Record<string, unknown>;
    subject?: string;
    place?: 'roster' | 'panel';
    file: string;
    data: string;
    sortBy?: string;
    /** More card, sort and search settings of the roster stage. */
    rosterOptions?: Record<string, unknown>;
    /**
     * Another file, which a roster stage for the same node type reads before
     * the stage under test. The host reads its columns too.
     */
    earlier?: Readonly<{ file: string; data: string }>;
  }>;

  const CSV_POSITION = '"{""x"":0.25,""y"":0.75}"';
  const jsonRow = (attributes: Record<string, unknown>) =>
    JSON.stringify({ nodes: [{ [entityAttributesProperty]: attributes }] });

  /**
   * The schema 8 protocol of `testCase` migrated with the columns that a host
   * reads from its file, and the nodes that the interview makes from the
   * file's rows for the one stage that reads it.
   */
  const readAfterMigration = async ({
    types,
    subject = PERSON,
    place = 'roster',
    file,
    data,
    sortBy,
    rosterOptions = {},
    earlier,
  }: Case) => {
    const stageSubject = { entity: 'node', type: subject };
    const stage =
      place === 'roster'
        ? {
            id: testId('v8 roster'),
            type: 'NameGeneratorRoster',
            label: 'Roster',
            subject: stageSubject,
            dataSource: 'people',
            prompts: [{ id: testId('v8 roster prompt'), text: 'Who?' }],
            ...(sortBy === undefined
              ? {}
              : {
                  sortOptions: {
                    sortOrder: [{ property: sortBy, direction: 'asc' }],
                  },
                }),
            ...rosterOptions,
          }
        : {
            id: testId('v8 names'),
            type: 'NameGenerator',
            label: 'Names',
            subject: stageSubject,
            // The panel case reads a file for the person type.
            form: {
              title: 'Add',
              fields: [
                {
                  id: testId('v8 name field'),
                  variable: PERSON_NAME,
                  prompt: 'Name',
                },
              ],
            },
            prompts: [{ id: testId('v8 names prompt'), text: 'Who?' }],
            panels: [
              { id: testId('v8 panel'), title: 'People', dataSource: 'people' },
            ],
          };
    const earlierStage =
      earlier === undefined
        ? []
        : [
            {
              id: testId('v8 earlier roster'),
              type: 'NameGeneratorRoster',
              label: 'Earlier roster',
              subject: stageSubject,
              dataSource: 'earlier',
              prompts: [{ id: testId('v8 earlier prompt'), text: 'Who?' }],
            },
          ];
    const document = {
      name: 'Rosters',
      schemaVersion: 8,
      codebook: { node: types, edge: {}, ego: { variables: {} } },
      assetManifest: {
        people: { id: 'people', type: 'network', name: file, source: file },
        ...(earlier === undefined
          ? {}
          : {
              earlier: {
                id: 'earlier',
                type: 'network',
                name: earlier.file,
                source: earlier.file,
              },
            }),
      },
      stages: [...earlierStage, stage],
    };
    const files = new Map([
      ['people', { file, data }],
      ...(earlier === undefined ? [] : [['earlier', earlier] as const]),
    ]);
    const resources = await collectMigrationResources(
      document,
      [...files].map(([id, asset]) => ({
        id,
        name: asset.file,
        data: asset.data,
      })),
    );
    expect(Object.keys(resources.dataFileColumns).toSorted()).toEqual(
      [...files.keys()].toSorted(),
    );
    const migrated = migrateProtocol(document, 9, resources);

    stubFetch(
      Object.fromEntries(
        [...files].map(([assetId, asset]) => [`stub://${assetId}`, asset.data]),
      ),
    );
    const pools = await collectRosterExternalData({
      stages: migrated.stages,
      codebook: migrated.codebook,
      resolveAsset: (assetId) => {
        const asset = files.get(assetId);
        if (asset === undefined) throw new Error(`No file ${assetId}`);
        return Promise.resolve({
          url: `stub://${assetId}`,
          sourceFileName: asset.file,
        });
      },
    });
    // The stage under test is the one that reads `people`; the migration
    // gives stages new ids.
    const migratedStage = migrated.stages.find(
      (candidate) =>
        ('dataSource' in candidate && candidate.dataSource === 'people') ||
        ('panels' in candidate &&
          (candidate.panels ?? []).some(
            (panel) => panel.dataSource === 'people',
          )),
    );
    if (migratedStage === undefined) throw new Error('The stage was removed');
    const nodes = pools[migratedStage.id];
    if (nodes === undefined) throw new Error('The file was not read');
    expect(nodes).toHaveLength(1);
    return {
      migrated,
      migratedStage,
      attributes: nodes[0]?.[entityAttributesProperty],
    };
  };

  /** The id of the attribute of `type` called `name` after the migration. */
  const attributeNamed = (
    migrated: Awaited<ReturnType<typeof readAfterMigration>>['migrated'],
    type: string,
    name: string,
  ) => {
    const entry = Object.entries(
      migrated.codebook.node?.[type]?.variables ?? {},
    ).find(([, variable]) => variable.name === name);
    if (entry === undefined) throw new Error(`No attribute called ${name}`);
    return entry[0];
  };

  const position = { x: 0.25, y: 0.75 };

  it.each<[string, Case, Record<string, unknown>]>([
    [
      'the <name>_x and <name>_y columns of a roster',
      {
        types: { [PERSON]: person() },
        file: 'people.csv',
        data: 'Name,Position_x,Position_y\nAda,0.25,0.75\n',
      },
      { [PERSON_NAME]: 'Ada', [SPOT]: position },
    ],
    [
      'the <name>_x and <name>_y columns of a side panel',
      {
        types: { [PERSON]: person() },
        place: 'panel',
        file: 'people.csv',
        data: 'Name,Position_x,Position_y\nAda,0.25,0.75\n',
      },
      { [PERSON_NAME]: 'Ada', [SPOT]: position },
    ],
    [
      'the <id>_x and <id>_y columns',
      {
        types: { [PERSON]: person() },
        file: 'people.csv',
        data: `Name,${SPOT}_x,${SPOT}_y\nAda,0.25,0.75\n`,
      },
      { [PERSON_NAME]: 'Ada', [SPOT]: position },
    ],
    [
      'a CSV column named after the layout',
      {
        types: { [PERSON]: person() },
        file: 'people.csv',
        data: `Name,Position\nAda,${CSV_POSITION}\n`,
      },
      { [PERSON_NAME]: 'Ada', [SPOT]: position },
    ],
    [
      "a CSV column named with the layout's id",
      {
        types: { [PERSON]: person() },
        file: 'people.csv',
        data: `Name,${SPOT}\nAda,${CSV_POSITION}\n`,
      },
      { [PERSON_NAME]: 'Ada', [SPOT]: position },
    ],
    [
      'a JSON attribute named after the layout',
      {
        types: { [PERSON]: person() },
        file: 'people.json',
        data: jsonRow({ Name: 'Ada', Position: position }),
      },
      { [PERSON_NAME]: 'Ada', [SPOT]: position },
    ],
    [
      "a JSON attribute named with the layout's id",
      {
        types: { [PERSON]: person() },
        file: 'people.json',
        data: jsonRow({ Name: 'Ada', [SPOT]: position }),
      },
      { [PERSON_NAME]: 'Ada', [SPOT]: position },
    ],
    [
      'the columns of two layouts',
      {
        types: {
          [PERSON]: person({ [HOME]: { name: 'Home', type: 'layout' } }),
        },
        file: 'people.csv',
        data: 'Position_x,Position_y,Home_x,Home_y\n0.25,0.75,0.5,0.5\n',
      },
      { [SPOT]: position, [HOME]: { x: 0.5, y: 0.5 } },
    ],
    [
      "the columns of the second node type's layout, which the migration renames",
      {
        types: {
          [PERSON]: person(),
          [PLACE]: v8Type('Place', 'node-color-seq-2', {
            [PLACE_NAME_V8]: { name: 'Name', type: 'text' },
            [PLACE_SPOT]: { name: 'Position', type: 'layout' },
          }),
        },
        subject: PLACE,
        file: 'places.csv',
        data: 'Name,Position_x,Position_y\nHome,0.25,0.75\n',
      },
      { [PLACE_NAME_V8]: 'Home', [PLACE_SPOT]: position },
    ],
    [
      "the <id>_x and <id>_y columns of the second node type's layout, which the migration renames",
      {
        types: {
          [PERSON]: person(),
          [PLACE]: v8Type('Place', 'node-color-seq-2', {
            [PLACE_NAME_V8]: { name: 'Name', type: 'text' },
            [PLACE_SPOT]: { name: 'Position', type: 'layout' },
          }),
        },
        subject: PLACE,
        file: 'places.csv',
        data: `Name,${PLACE_SPOT}_x,${PLACE_SPOT}_y\nHome,0.25,0.75\n`,
      },
      { [PLACE_NAME_V8]: 'Home', [PLACE_SPOT]: position },
    ],
    [
      'columns whose headings spell the name decomposed',
      {
        types: {
          [PERSON]: person({ [HOME]: { name: 'Café', type: 'layout' } }),
        },
        file: 'people.csv',
        data: 'Café_x,Café_y\n0.25,0.75\n',
      },
      { [HOME]: position },
    ],
  ])(
    'reads %s as the position that schema 8 read',
    async (_case, testCase, expected) => {
      const { attributes } = await readAfterMigration(testCase);
      expect(attributes).toEqual(expected);
    },
  );

  // Schema 8 read only a CSV file's <name>_x and <name>_y columns as
  // coordinates (`getVariableTypeReplacements`). It kept a JSON network's
  // under the layout's id followed by `_x` or `_y`, and the roster's card and
  // sort settings that named them found them there
  // (`getParentKeyByNameValue`). So they are stored in new attributes, which
  // the settings now name.
  it('stores the <name>_x and <name>_y attributes of a JSON network in attributes that the settings name, as schema 8 kept them', async () => {
    const { migrated, migratedStage, attributes } = await readAfterMigration({
      types: { [PERSON]: person() },
      file: 'people.json',
      data: jsonRow({ Name: 'Ada', Position_x: 0.25, Position_y: 0.75 }),
      rosterOptions: {
        cardOptions: {
          additionalProperties: [{ label: 'X', variable: 'Position_x' }],
        },
        sortOptions: {
          sortOrder: [{ property: 'Position_x', direction: 'asc' }],
          sortableProperties: [{ label: 'Y', variable: 'Position_y' }],
        },
      },
    });
    const x = attributeNamed(migrated, PERSON, 'Position_x');
    const y = attributeNamed(migrated, PERSON, 'Position_y');
    expect(attributes).toEqual({ [PERSON_NAME]: 'Ada', [x]: 0.25, [y]: 0.75 });
    expect(migratedStage).toMatchObject({
      cardOptions: { additionalProperties: [{ variable: x }] },
      sortOptions: {
        sortOrder: [{ property: x }],
        sortableProperties: [{ variable: y }],
      },
    });
  });

  // Schema 8 turned a CSV file's coordinate columns into the layout's
  // position, so a setting that named one found nothing.
  it('removes a setting that names a coordinate column of a CSV file', async () => {
    const { migratedStage, attributes } = await readAfterMigration({
      types: { [PERSON]: person() },
      file: 'people.csv',
      data: 'Name,Position_x,Position_y\nAda,0.25,0.75\n',
      rosterOptions: {
        cardOptions: {
          additionalProperties: [{ label: 'X', variable: 'Position_x' }],
        },
      },
    });
    expect(attributes).toEqual({ [PERSON_NAME]: 'Ada', [SPOT]: position });
    expect(migratedStage).toMatchObject({
      cardOptions: { additionalProperties: [] },
    });
  });

  // The migration removes the characters that XML cannot contain from the
  // layout's name; the file still names the layout as schema 8 named it.
  it('reads the coordinate columns named after the name that a layout attribute had in schema 8', async () => {
    const { attributes } = await readAfterMigration({
      types: {
        [PERSON]: person({
          [SPOT]: { name: 'Posi\u0007tion', type: 'layout' },
        }),
      },
      file: 'people.csv',
      data: 'Name,Posi\u0007tion_x,Posi\u0007tion_y\nAda,0.25,0.75\n',
    });
    expect(attributes).toEqual({ [PERSON_NAME]: 'Ada', [SPOT]: position });
  });

  // The attributes created for one file are not attributes of schema 8, so
  // they do not change how the columns of another file are read.
  it('reads the coordinate columns of a CSV file after a JSON file has the same headings', async () => {
    const { attributes } = await readAfterMigration({
      types: { [PERSON]: person() },
      earlier: {
        file: 'earlier.json',
        data: jsonRow({ Position_x: 0.5, Position_y: 0.5 }),
      },
      file: 'people.csv',
      data: 'Name,Position_x,Position_y\nAda,0.25,0.75\n',
    });
    expect(attributes).toEqual({ [PERSON_NAME]: 'Ada', [SPOT]: position });
  });

  // A layout whose key is not a UUID is given a new id by the migration, so
  // a heading made from its key no longer names its id.
  it('reads the <key>_x and <key>_y columns of a layout whose key the migration replaces', async () => {
    const { migrated, attributes } = await readAfterMigration({
      types: {
        [PERSON]: person({ spot: { name: 'Spot', type: 'layout' } }),
      },
      file: 'people.csv',
      data: 'spot_x,spot_y\n0.25,0.75\n',
    });
    const others = Object.keys(migrated.codebook.layouts ?? {}).filter(
      (id) => id !== SPOT,
    );
    expect(others).toHaveLength(1);
    const [spot] = others;
    if (spot === undefined) throw new Error('No layout for the key spot');
    expect(spot).not.toBe('spot');
    expect(attributes).toEqual({ [spot]: position });
  });

  // The migration cannot know how schema 8 read the columns of a file that
  // the host could not read, so the interview is never given a mapping that
  // it guessed.
  it('cannot be migrated when the host could not read the file', async () => {
    const document = {
      name: 'Rosters',
      schemaVersion: 8,
      codebook: {
        node: { [PERSON]: person() },
        edge: {},
        ego: { variables: {} },
      },
      assetManifest: {
        people: {
          id: 'people',
          type: 'network',
          name: 'people.json',
          source: 'people.json',
        },
      },
      stages: [
        {
          id: testId('v8 roster'),
          type: 'NameGeneratorRoster',
          label: 'Roster',
          subject: { entity: 'node', type: PERSON },
          dataSource: 'people',
          prompts: [{ id: testId('v8 roster prompt'), text: 'Who?' }],
        },
      ],
    };
    const resources = await collectMigrationResources(document, [
      { id: 'people', name: 'people.json', data: '{nodes' },
    ]);
    expect(resources.dataFileColumns).toEqual({
      people: { failure: 'unreadable' },
    });
    expect(() => migrateProtocol(document, 9, resources)).toThrow(
      expect.objectContaining({
        name: 'MigrationResourceError',
        problem: {
          kind: 'unreadable',
          file: 'people.json',
          place: { kind: 'stage', stage: 'Roster' },
        },
      }),
    );
  });

  // A file that the host could read shows which headings name a layout by its
  // key, so the key is kept even when another attribute has that name.
  it.each<[string, V8Variables]>([
    ['a layout', { [HOME]: { name: 'spot', type: 'layout' } }],
    ['an attribute', { [THING_POSITION]: { name: 'spot', type: 'text' } }],
  ])(
    "reads a column named with a layout's key as its position beside %s with that name",
    async (_case, variables) => {
      const { migrated, attributes } = await readAfterMigration({
        types: {
          [PERSON]: v8Type('Person', 'node-color-seq-1', {
            [PERSON_NAME]: { name: 'Name', type: 'text' },
            spot: { name: 'Position', type: 'layout' },
            ...variables,
          }),
        },
        file: 'people.csv',
        data: `Name,spot\nAda,${CSV_POSITION}\n`,
      });
      const spot = Object.entries(migrated.codebook.layouts ?? {}).find(
        ([, layout]) => layout.name === 'Position',
      )?.[0];
      if (spot === undefined) throw new Error('No layout called Position');
      expect(attributes).toEqual({ [PERSON_NAME]: 'Ada', [spot]: position });
    },
  );

  it.each<[string, Case, string[]]>([
    [
      'columns that spell the name of the layout with another case',
      {
        types: { [PERSON]: person() },
        file: 'people.csv',
        data: 'position_x,position_y\n0.25,0.75\n',
      },
      ['position_x', 'position_y'],
    ],
    [
      'the columns of a node type that has no layout of that name',
      {
        types: {
          [PERSON]: person(),
          [THING]: v8Type('Thing', 'node-color-seq-3', {
            [THING_NAME]: { name: 'Name', type: 'text' },
          }),
        },
        subject: THING,
        file: 'things.csv',
        data: 'Position_x,Position_y\n0.25,0.75\n',
      },
      ['Position_x', 'Position_y'],
    ],
  ])(
    'stores %s in attributes, as schema 8 did',
    async (_case, testCase, names) => {
      const { migrated, attributes } = await readAfterMigration(testCase);
      const type = testCase.subject ?? PERSON;
      expect(attributes).toEqual(
        Object.fromEntries(
          names.map((name, index) => [
            attributeNamed(migrated, type, name),
            [0.25, 0.75][index],
          ]),
        ),
      );
    },
  );

  it('stores a <name>_x column in the attribute of that name, rather than as a coordinate of the layout', async () => {
    const { attributes } = await readAfterMigration({
      types: {
        [PERSON]: person({
          [THING_POSITION]: { name: 'Position_x', type: 'text' },
        }),
      },
      file: 'people.csv',
      data: 'Position_x\n0.25\n',
    });
    expect(attributes).toEqual({ [THING_POSITION]: '0.25' });
  });

  it('stores a column in the attribute named like it, rather than as part of a layout named like it', async () => {
    const { migrated, attributes } = await readAfterMigration({
      types: {
        [PERSON]: person(),
        [THING]: v8Type('Thing', 'node-color-seq-3', {
          [THING_POSITION]: { name: 'Position', type: 'text' },
        }),
      },
      subject: THING,
      file: 'things.csv',
      data: 'Position\nShelf\n',
    });
    expect(attributeNamed(migrated, THING, 'Position')).toBe(THING_POSITION);
    expect(attributes).toEqual({ [THING_POSITION]: 'Shelf' });
  });

  // The network exporter writes a categorical attribute to a CSV file as one
  // column for each option, holding true or false, and schema 8 read the
  // columns back as the attribute's answer.
  describe("the columns of a categorical attribute's options", () => {
    const CATEGORY = testVariableId('v8 category');
    const withCategory = () =>
      person({
        [CATEGORY]: {
          name: 'Category',
          type: 'categorical',
          options: [
            { label: 'Friend', value: 'friend' },
            { label: 'Family', value: 'family' },
          ],
        },
      });

    it.each<[string, string]>([
      ['in a roster', 'roster'],
      ['in a side panel', 'panel'],
    ])(
      'are read as the options whose columns are true, %s',
      async (_case, place) => {
        const { attributes } = await readAfterMigration({
          types: { [PERSON]: withCategory() },
          place: place === 'roster' ? 'roster' : 'panel',
          file: 'people.csv',
          data: 'Name,Category_friend,Category_family\nAda,true,FALSE\n',
        });
        expect(attributes).toEqual({
          [PERSON_NAME]: 'Ada',
          [CATEGORY]: ['friend'],
        });
      },
    );

    it('are read by the key of the attribute, in the order of its options', async () => {
      const { attributes } = await readAfterMigration({
        types: { [PERSON]: withCategory() },
        file: 'people.csv',
        data: `Name,${CATEGORY}_family,${CATEGORY}_friend\nAda,True,true\n`,
      });
      expect(attributes).toEqual({
        [PERSON_NAME]: 'Ada',
        [CATEGORY]: ['friend', 'family'],
      });
    });

    it('give no answer when none is true', async () => {
      const { attributes } = await readAfterMigration({
        types: { [PERSON]: withCategory() },
        file: 'people.csv',
        data: 'Name,Category_friend,Category_family\nAda,false,\n',
      });
      expect(attributes).toEqual({ [PERSON_NAME]: 'Ada' });
    });

    it('are kept as attributes of their own in a JSON network, as schema 8 kept them', async () => {
      const { migrated, attributes } = await readAfterMigration({
        types: { [PERSON]: withCategory() },
        file: 'people.json',
        data: jsonRow({ Name: 'Ada', Category_friend: true }),
      });
      expect(attributes).toEqual({
        [PERSON_NAME]: 'Ada',
        [attributeNamed(migrated, PERSON, 'Category_friend')]: true,
      });
    });
  });
});

describe('collectRosterExternalData', () => {
  it('parses a CSV roster into nodes of the stage subject type', async () => {
    stubFetch({ 'stub://roster': PEOPLE_CSV });
    const cleanup = vi.fn();
    const resolveAsset: ResolveRosterAsset = vi
      .fn()
      .mockResolvedValue(resolved('roster', { cleanup }));

    const result = await collectRosterExternalData({
      stages: [rosterStage('stage-ngr', 'roster')],
      codebook,
      resolveAsset,
    });

    expect(result[testId('stage-ngr')]).toHaveLength(3);
    const [first] = result[testId('stage-ngr')]!;
    expect(first!.type).toBe(PERSON);
    expect(first![entityAttributesProperty][NAME]).toBe('Ada');
    // cleanup runs after a successful parse too, not only on failure.
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  // A stage's column mapping names only the columns that it stores in
  // attributes. The columns that give positions are read by the name that the
  // node type gives a layout for its data files (`rosterLayoutNames`), or else
  // by the layout's own name, whatever the mapping names.
  it("places the stage's nodes from a row's layout columns while the stage maps other columns", async () => {
    const SPOT = testVariableId('spot');
    const MAP = testVariableId('map');
    const person = codebook.node?.[PERSON];
    if (person === undefined) throw new Error('The codebook has no person');
    stubFetch({
      'stub://roster':
        'Name,Age,Position_x,Position_y,map_x,map_y\nAda,36,0.25,0.75,0.1,0.9\n',
    });

    const result = await collectRosterExternalData({
      stages: [rosterStage('stage-ngr', 'roster')],
      codebook: {
        ...codebook,
        layouts: { [SPOT]: { name: 'Spot' }, [MAP]: { name: 'map' } },
        node: {
          ...codebook.node,
          [PERSON]: { ...person, rosterLayoutNames: { Position: SPOT } },
        },
      },
      resolveAsset: vi.fn().mockResolvedValue(resolved('roster')),
    });

    const [ada] = result[testId('stage-ngr')] ?? [];
    expect(ada?.[entityAttributesProperty]).toEqual({
      [NAME]: 'Ada',
      [AGE]: 36,
      [SPOT]: { x: 0.25, y: 0.75 },
      [MAP]: { x: 0.1, y: 0.9 },
    });
  });

  it('offers only the rows a filtered panel would show', async () => {
    stubFetch({ 'stub://panel': PEOPLE_CSV });
    const resolveAsset: ResolveRosterAsset = vi
      .fn()
      .mockResolvedValue(resolved('panel'));

    const panels: Panel[] = [
      {
        id: testId('b'),
        title: { en: 'Older people' },
        dataSource: 'panel',
        columnMapping: PEOPLE_MAPPING,
        filter: ageFilter,
      },
    ];

    const result = await collectRosterExternalData({
      stages: [nameGeneratorStage('stage-ng', panels)],
      codebook,
      resolveAsset,
    });

    expect(result[testId('stage-ng')]).toHaveLength(2);
    const names = result[testId('stage-ng')]!.map(
      (n) => n[entityAttributesProperty][NAME],
    );
    expect(names).not.toContain('Ada');
  });

  it('merges multiple panels by primary key and ignores existing-dataSource panels', async () => {
    stubFetch({
      'stub://panel-people': PEOPLE_CSV,
      'stub://panel-places': PLACES_CSV,
    });
    const resolveAsset: ResolveRosterAsset = vi.fn((assetId: string) => {
      if (assetId === 'panel-people' || assetId === 'panel-places') {
        return Promise.resolve(resolved(assetId));
      }
      return Promise.resolve(null);
    });

    const panels: Panel[] = [
      { id: testId('a'), title: { en: 'Previously' }, dataSource: 'existing' },
      {
        id: testId('b'),
        title: { en: 'People' },
        dataSource: 'panel-people',
        columnMapping: PEOPLE_MAPPING,
      },
      {
        id: testId('c'),
        title: { en: 'Places' },
        dataSource: 'panel-places',
        columnMapping: PEOPLE_MAPPING,
      },
    ];

    const result = await collectRosterExternalData({
      stages: [nameGeneratorStage('stage-ng', panels)],
      codebook,
      resolveAsset,
    });

    // 3 people + 2 places, with the "existing" panel contributing nothing.
    expect(result[testId('stage-ng')]).toHaveLength(5);
    expect(resolveAsset).not.toHaveBeenCalledWith('existing');
  });

  it('parses the same asset once per subject type and mapping, and produces per-type pools', async () => {
    stubFetch({ 'stub://roster': PEOPLE_CSV });
    const resolveAsset: ResolveRosterAsset = vi
      .fn()
      .mockResolvedValue(resolved('roster'));

    const result = await collectRosterExternalData({
      stages: [
        rosterStage('as-person-a', 'roster'),
        rosterStage('as-person-b', 'roster'),
        {
          id: testId('as-place'),
          label: { en: 'Roster' },
          type: 'NameGeneratorRoster',
          allAddedNotice: {
            en: 'There is nothing left to add from this list.',
          },
          panelTitle: { en: 'Available to add' },
          subject: { entity: 'node', types: [PLACE] },
          dataSource: 'roster',
          columnMapping: PLACES_MAPPING,
          prompts: [{ id: testId('p1'), text: { en: 'Pick places' } }],
        },
      ],
      codebook,
      resolveAsset,
    });

    // Same assetId + same subject type (person) + same mapping is parsed once
    // and reused. A different subject type (place) triggers a second parse.
    expect(resolveAsset).toHaveBeenCalledTimes(2);
    expect(result[testId('as-person-a')]![0]!.type).toBe(PERSON);
    expect(result[testId('as-person-b')]![0]!.type).toBe(PERSON);
    expect(result[testId('as-place')]![0]!.type).toBe(PLACE);
    expect(
      result[testId('as-place')]![0]![entityAttributesProperty][PLACE_NAME],
    ).toBe('Ada');
  });

  it('parses the same asset again for a stage that maps its columns differently', async () => {
    stubFetch({ 'stub://roster': PEOPLE_CSV });
    const resolveAsset: ResolveRosterAsset = vi
      .fn()
      .mockResolvedValue(resolved('roster'));

    const result = await collectRosterExternalData({
      stages: [
        rosterStage('both', 'roster'),
        rosterStage('name-only', 'roster', [
          { column: 'Name', variable: asEntityAttributeReference(NAME) },
        ]),
      ],
      codebook,
      resolveAsset,
    });

    expect(resolveAsset).toHaveBeenCalledTimes(2);
    expect(result[testId('both')]![0]![entityAttributesProperty]).toEqual({
      [NAME]: 'Ada',
      [AGE]: 36,
    });
    expect(result[testId('name-only')]![0]![entityAttributesProperty]).toEqual({
      [NAME]: 'Ada',
    });
    // The mapping does not change which node a row is.
    expect(result[testId('name-only')]![0]![entityPrimaryKeyProperty]).toBe(
      result[testId('both')]![0]![entityPrimaryKeyProperty],
    );
  });

  it('isolates a failing parse: sibling stages keep their pools, console.error fires, cleanup still runs', async () => {
    stubFetch({ 'stub://roster': PEOPLE_CSV });
    const okCleanup = vi.fn();
    const brokenCleanup = vi.fn();
    const resolveAsset: ResolveRosterAsset = vi.fn((assetId: string) => {
      if (assetId === 'roster') {
        return Promise.resolve(resolved('roster', { cleanup: okCleanup }));
      }
      if (assetId === 'broken') {
        return Promise.resolve(
          resolved('broken', {
            url: 'stub://broken',
            cleanup: brokenCleanup,
          }),
        );
      }
      return Promise.resolve(null);
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const result = await collectRosterExternalData({
      stages: [rosterStage('ok', 'roster'), rosterStage('bad', 'broken')],
      codebook,
      resolveAsset,
    });

    expect(result[testId('ok')]).toHaveLength(3);
    expect(result[testId('bad')]).toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('"broken"'),
      expect.any(Error),
    );
    expect(brokenCleanup).toHaveBeenCalledTimes(1);
  });

  it('keeps every row when a later row has a value that its attribute cannot store', async () => {
    stubFetch({
      'stub://roster': 'Name,Age\nAda,36\nGrace,not-a-number\n',
    });
    const cleanup = vi.fn();
    const resolveAsset: ResolveRosterAsset = vi
      .fn()
      .mockResolvedValue(resolved('roster', { cleanup }));

    const result = await collectRosterExternalData({
      stages: [rosterStage('stage-ngr', 'roster')],
      codebook,
      resolveAsset,
    });

    expect(
      result[testId('stage-ngr')]?.map(
        (node) => node[entityAttributesProperty],
      ),
    ).toEqual([{ [NAME]: 'Ada', [AGE]: 36 }, { [NAME]: 'Grace' }]);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('isolates a failing resolveAsset the same way, without calling cleanup', async () => {
    stubFetch({ 'stub://roster': PEOPLE_CSV });
    const resolveAsset: ResolveRosterAsset = vi.fn((assetId: string) => {
      if (assetId === 'roster') {
        return Promise.resolve(resolved('roster'));
      }
      return Promise.reject(new Error('could not decrypt asset'));
    });
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const result = await collectRosterExternalData({
      stages: [rosterStage('ok', 'roster'), rosterStage('bad', 'unreadable')],
      codebook,
      resolveAsset,
    });

    expect(result[testId('ok')]).toHaveLength(3);
    expect(result[testId('bad')]).toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('"unreadable"'),
      expect.any(Error),
    );
  });

  it('drops draft roster stages missing subject or dataSource, leaving siblings intact', async () => {
    stubFetch({ 'stub://roster': PEOPLE_CSV });
    const resolveAsset: ResolveRosterAsset = vi.fn((assetId: string) => {
      if (assetId === 'roster') {
        return Promise.resolve(resolved('roster'));
      }
      return Promise.resolve(null);
    });

    // Draft/unvalidated stages the host may feed in: `subject` or `dataSource`
    // absent despite the schema types marking them required.
    const draftMissingSubject = {
      id: testId('draft-no-subject'),
      label: 'Roster',
      type: 'NameGeneratorRoster',
      allAddedNotice: localized('There is nothing left to add from this list.'),
      dataSource: 'draft-roster',
      prompts: [{ id: testId('p1'), text: 'Pick people' }],
    } as unknown as Stage;
    const draftMissingDataSource = {
      id: testId('draft-no-source'),
      label: 'Roster',
      type: 'NameGeneratorRoster',
      allAddedNotice: localized('There is nothing left to add from this list.'),
      subject: { entity: 'node', types: [PERSON] },
      prompts: [{ id: testId('p1'), text: 'Pick people' }],
    } as unknown as Stage;

    // A throw would reject this await and fail the test.
    const result = await collectRosterExternalData({
      stages: [
        draftMissingSubject,
        draftMissingDataSource,
        rosterStage('ok', 'roster'),
      ],
      codebook,
      resolveAsset,
    });

    expect(result[testId('ok')]).toHaveLength(3);
    expect(result[testId('draft-no-subject')]).toBeUndefined();
    expect(result[testId('draft-no-source')]).toBeUndefined();
    // The dropped stages never reach asset resolution.
    expect(resolveAsset).not.toHaveBeenCalledWith('draft-roster');
    expect(resolveAsset).toHaveBeenCalledWith('roster');
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a node subject with no types', { entity: 'node' }],
    [
      'a node subject whose types is a string',
      { entity: 'node', types: PERSON },
    ],
    ['a node subject listing a number', { entity: 'node', types: [1] }],
    [
      'a node subject listing two types',
      { entity: 'node', types: [PERSON, PERSON] },
    ],
  ])(
    'drops a draft roster stage whose subject is %s, leaving siblings intact',
    async (_, subject) => {
      stubFetch({ 'stub://roster': PEOPLE_CSV });
      const resolveAsset: ResolveRosterAsset = vi.fn((assetId: string) =>
        Promise.resolve(assetId === 'roster' ? resolved('roster') : null),
      );
      const draft = {
        id: testId('draft-subject'),
        label: 'Roster',
        type: 'NameGeneratorRoster',
        allAddedNotice: localized(
          'There is nothing left to add from this list.',
        ),
        unnamedLabel: localized('Unnamed {count}'),
        dataSource: 'draft-roster',
        subject,
        prompts: [{ id: testId('p1'), text: 'Pick people' }],
      } as unknown as Stage;

      // A throw would reject this await and fail the test.
      const result = await collectRosterExternalData({
        stages: [draft, rosterStage('ok', 'roster')],
        codebook,
        resolveAsset,
      });

      expect(result[testId('ok')]).toHaveLength(3);
      expect(result[testId('draft-subject')]).toBeUndefined();
      expect(resolveAsset).not.toHaveBeenCalledWith('draft-roster');
    },
  );

  it('collapses byte-identical rows from two panels to one entry per content hash', async () => {
    stubFetch({
      'stub://panel-a': PEOPLE_CSV,
      'stub://panel-b': PEOPLE_CSV,
    });
    const resolveAsset: ResolveRosterAsset = vi.fn((assetId: string) => {
      if (assetId === 'panel-a' || assetId === 'panel-b') {
        return Promise.resolve(resolved(assetId));
      }
      return Promise.resolve(null);
    });

    const panels: Panel[] = [
      {
        id: testId('a'),
        title: { en: 'First' },
        dataSource: 'panel-a',
        columnMapping: PEOPLE_MAPPING,
      },
      {
        id: testId('b'),
        title: { en: 'Second' },
        dataSource: 'panel-b',
        columnMapping: PEOPLE_MAPPING,
      },
    ];

    const result = await collectRosterExternalData({
      stages: [nameGeneratorStage('stage-ng', panels)],
      codebook,
      resolveAsset,
    });

    // Both panels parse independently, but byte-identical content yields
    // identical content-hash primary keys, so the later source overwrites the
    // earlier one in the merge map: three rows in, three entries out (not six).
    expect(result[testId('stage-ng')]).toHaveLength(3);
    const keys = result[testId('stage-ng')]!.map(
      (n) => n[entityPrimaryKeyProperty],
    );
    expect(new Set(keys).size).toBe(3);
  });

  it('emits an empty pool for a roster that resolves but has no rows', async () => {
    stubFetch({ 'stub://empty': EMPTY_CSV });
    const cleanup = vi.fn();
    const resolveAsset: ResolveRosterAsset = vi
      .fn()
      .mockResolvedValue(resolved('empty', { cleanup }));

    const result = await collectRosterExternalData({
      stages: [rosterStage('stage-ngr', 'empty')],
      codebook,
      resolveAsset,
    });

    // Key present (a resolvable but empty roster), distinct from an absent key.
    expect(testId('stage-ngr') in result).toBe(true);
    expect(result[testId('stage-ngr')]).toEqual([]);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('emits an empty pool when a panel filter removes every row', async () => {
    stubFetch({ 'stub://panel': PEOPLE_CSV });
    const resolveAsset: ResolveRosterAsset = vi
      .fn()
      .mockResolvedValue(resolved('panel'));

    const panels: Panel[] = [
      {
        id: testId('b'),
        title: { en: 'Nobody' },
        dataSource: 'panel',
        columnMapping: PEOPLE_MAPPING,
        filter: impossibleAgeFilter,
      },
    ];

    const result = await collectRosterExternalData({
      stages: [nameGeneratorStage('stage-ng', panels)],
      codebook,
      resolveAsset,
    });

    expect(testId('stage-ng') in result).toBe(true);
    expect(result[testId('stage-ng')]).toEqual([]);
  });

  it('omits a stage whose only source cannot be resolved', async () => {
    const resolveAsset: ResolveRosterAsset = vi.fn().mockResolvedValue(null);

    const result = await collectRosterExternalData({
      stages: [rosterStage('all-failed', 'missing')],
      codebook,
      resolveAsset,
    });

    // Every source failed, so the stage is absent — generation falls back to
    // fabrication rather than treating this as a known-empty roster.
    expect(testId('all-failed') in result).toBe(false);
    expect(result).toEqual({});
  });

  it('emits an empty pool when one source fails but another succeeds with no rows', async () => {
    stubFetch({ 'stub://empty': EMPTY_CSV });
    // spyOn returns the file's already-installed spy; clear its accumulated
    // calls so the count below is scoped to this test.
    vi.spyOn(console, 'error')
      .mockImplementation(() => {})
      .mockClear();
    const resolveAsset: ResolveRosterAsset = vi.fn((assetId: string) =>
      Promise.resolve(resolved(assetId)),
    );

    const panels: Panel[] = [
      {
        id: testId('a'),
        title: { en: 'Broken' },
        dataSource: 'broken',
        columnMapping: PEOPLE_MAPPING,
      },
      {
        id: testId('b'),
        title: { en: 'Empty' },
        dataSource: 'empty',
        columnMapping: PEOPLE_MAPPING,
      },
    ];

    const result = await collectRosterExternalData({
      stages: [nameGeneratorStage('stage-ng', panels)],
      codebook,
      resolveAsset,
    });

    // One source parsed successfully (with zero rows), so the roster is known
    // empty — key present with [] — despite the sibling source failing.
    expect(testId('stage-ng') in result).toBe(true);
    expect(result[testId('stage-ng')]).toEqual([]);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it('returns {} and never calls resolveAsset when no stage has a roster data source', async () => {
    const resolveAsset: ResolveRosterAsset = vi.fn();

    const result = await collectRosterExternalData({
      stages: [
        {
          id: testId('info'),
          label: { en: 'Info' },
          type: 'Information',
          content: { en: '# Info' },
        },
      ],
      codebook,
      resolveAsset,
    });

    expect(result).toEqual({});
    expect(resolveAsset).not.toHaveBeenCalled();
  });
});

describe('filterExternalPanelNodes', () => {
  it('returns the input array unchanged when no filter is given', () => {
    const nodes = [
      {
        _uid: 'n1',
        type: PERSON,
        [entityAttributesProperty]: { [NAME]: 'Ada' },
      },
    ];

    expect(filterExternalPanelNodes(nodes)).toBe(nodes);
  });
});
