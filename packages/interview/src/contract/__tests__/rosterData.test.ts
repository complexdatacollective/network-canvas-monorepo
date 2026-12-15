import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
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
      { [NAME]: 'Grace', [ROLE]: 'lead' },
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
