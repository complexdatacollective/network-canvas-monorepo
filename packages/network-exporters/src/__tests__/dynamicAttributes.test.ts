import { DOMParser, type Element, MIME_TYPE } from '@xmldom/xmldom';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  type Codebook,
  dynamicValueNameFor,
  validateProtocol,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { parseCsvRecord } from '../formatters/__tests__/namesFixture';
import type { InterviewExportInput, ProtocolExportInput } from '../input';
import type { ExportOptions } from '../options';
import { runRecordedExport } from './exportHarness';
import { currentProtocolLanguages } from './protocolLanguagesFixture';
import {
  testObjectId,
  testOptionId,
  testTypeId,
  testVariableId,
} from './testIds';

const options: ExportOptions = {
  exportGraphML: true,
  exportCSV: true,
  globalOptions: {
    useScreenLayoutCoordinates: false,
    screenLayoutHeight: 1080,
    screenLayoutWidth: 1920,
  },
};

const FRIEND = testTypeId('friend');
const FAMILY = testTypeId('family');
const KNOWS = testTypeId('knows');
const LIVES_WITH = testTypeId('lives with');

const NAME = testVariableId('name');
const BORN = testVariableId('born');
const PHONE = testVariableId('phone');
const SUPPORT = testVariableId('support');
const FAMILY_NAME = testVariableId('family name');
const YEARS = testVariableId('years');
const EGO_TOWN = testVariableId('ego town');
const EGO_AGE = testVariableId('ego age');

const named = (value: string) => ({ value });
const nodeAttribute = (variableId: string) =>
  named(dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId }));
const functionResult = (id: string) =>
  named(dynamicValueNameFor({ kind: 'function', id }));
const interviewValue = (id: string) =>
  named(dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id }));

const attribute = (label: string) => testObjectId(`dynamic ${label}`);
const use = (label: string) => testObjectId(`function ${label}`);
const when = (label: string) => testObjectId(`condition ${label}`);

/** A condition of one rule. */
const oneRule = (
  type: 'node' | 'edge' | 'ego' | 'interview' | 'function',
  ruleOptions: Record<string, unknown>,
  about?: 'node' | 'edge',
) => ({
  ...(about !== undefined && { about }),
  rules: [
    {
      type,
      id: testObjectId(`rule ${type} ${JSON.stringify(ruleOptions)}`),
      options: ruleOptions,
    },
  ],
});

const optionsOf = (attributeLabel: string, ...values: string[]) =>
  values.map((value) => ({
    id: testOptionId(`${attributeLabel}/${value}`),
    label: { en: value },
    value,
  }));

const chosen = (attributeLabel: string, value: string) => ({
  option: testOptionId(`${attributeLabel}/${value}`),
});

/*
 * Two node types, two edge types, the participant and the interview, with each
 * type of dynamic attribute at least once.
 */
const storedCodebook = {
  node: {
    [FRIEND]: {
      ...nodeTypeFixture({
        name: 'Friend',
        variables: {
          [NAME]: { name: 'name', type: 'text' },
          [BORN]: { name: 'born', type: 'datetime' },
          [PHONE]: { name: 'phone', type: 'text', encrypted: true },
          [SUPPORT]: {
            name: 'support',
            type: 'categorical',
            options: optionsOf('support', 'money', 'advice'),
          },
        },
      }),
      label: {
        en: `{${nodeAttribute(NAME).value}} {${dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: 'node',
          id: attribute('age'),
        })}}`,
      },
      dynamicAttributes: {
        [attribute('shown name')]: {
          name: 'shown_name',
          type: 'text',
          value: nodeAttribute(NAME),
        },
        [attribute('age')]: {
          name: 'age',
          type: 'number',
          value: functionResult(use('age')),
        },
        [attribute('knows someone')]: {
          name: 'knows_someone',
          type: 'boolean',
          conditionId: when('knows someone'),
        },
        [attribute('birthday')]: {
          name: 'birthday',
          type: 'datetime',
          value: nodeAttribute(BORN),
        },
        [attribute('generation')]: {
          name: 'generation',
          type: 'categorical',
          options: optionsOf('generation', 'older', 'younger'),
          value: {
            cases: [
              {
                conditionId: when('over 60'),
                when: 'met',
                value: chosen('generation', 'older'),
              },
              {
                conditionId: when('has an age'),
                when: 'met',
                value: chosen('generation', 'younger'),
              },
            ],
          },
        },
        [attribute('phone shown')]: {
          name: 'phone_shown',
          type: 'text',
          value: nodeAttribute(PHONE),
        },
        [attribute('phone start')]: {
          name: 'phone_start',
          type: 'text',
          value: functionResult(use('phone start')),
        },
        [attribute('has phone')]: {
          name: 'has_phone',
          type: 'boolean',
          conditionId: when('has phone'),
        },
        [attribute('friend position')]: {
          name: 'position',
          type: 'number',
          value: functionResult(use('friend position')),
        },
        [attribute('friend people')]: {
          name: 'people',
          type: 'number',
          value: interviewValue(attribute('network size')),
        },
      },
      conditions: {
        [when('knows someone')]: oneRule(
          'edge',
          { type: KNOWS, operator: 'EXISTS' },
          'node',
        ),
        [when('over 60')]: oneRule(
          'node',
          {
            type: FRIEND,
            attribute: attribute('age'),
            operator: 'GREATER_THAN',
            value: 60,
          },
          'node',
        ),
        [when('has an age')]: oneRule(
          'node',
          { type: FRIEND, attribute: attribute('age'), operator: 'EXISTS' },
          'node',
        ),
        [when('has phone')]: oneRule(
          'node',
          { type: FRIEND, attribute: PHONE, operator: 'EXISTS' },
          'node',
        ),
      },
      functions: {
        [use('age')]: { function: 'yearsSince', date: nodeAttribute(BORN) },
        [use('phone start')]: {
          function: 'firstLetters',
          from: nodeAttribute(PHONE),
          count: { number: 3 },
        },
        [use('friend position')]: { function: 'nodeNumber', about: 'node' },
      },
    },
    [FAMILY]: {
      ...nodeTypeFixture({
        name: 'Family',
        variables: { [FAMILY_NAME]: { name: 'name', type: 'text' } },
      }),
      label: { en: `{${nodeAttribute(FAMILY_NAME).value}}` },
      dynamicAttributes: {
        [attribute('family position')]: {
          name: 'position',
          type: 'number',
          value: functionResult(use('family position')),
        },
        [attribute('family people')]: {
          name: 'people',
          type: 'number',
          value: interviewValue(attribute('network size')),
        },
      },
      conditions: {},
      functions: {
        [use('family position')]: { function: 'nodeNumber', about: 'node' },
      },
    },
  },
  edge: {
    [KNOWS]: {
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: { [YEARS]: { name: 'years', type: 'number' } },
      dynamicAttributes: {
        [attribute('months')]: {
          name: 'months',
          type: 'number',
          value: functionResult(use('months')),
        },
        [attribute('long')]: {
          name: 'long',
          type: 'boolean',
          conditionId: when('long'),
        },
      },
      conditions: {
        [when('long')]: oneRule(
          'edge',
          {
            type: KNOWS,
            attribute: YEARS,
            operator: 'GREATER_THAN',
            value: 5,
          },
          'edge',
        ),
      },
      functions: {
        [use('months')]: {
          function: 'multiply',
          values: [
            named(
              dynamicValueNameFor({
                kind: 'attribute',
                role: 'edge',
                variableId: YEARS,
              }),
            ),
            { number: 12 },
          ],
        },
      },
    },
    [LIVES_WITH]: {
      name: 'Lives with',
      color: 'edge-color-seq-2',
      dynamicAttributes: {
        [attribute('household')]: {
          name: 'household',
          type: 'number',
          value: { number: 1 },
        },
      },
    },
  },
  ego: {
    variables: {
      [EGO_TOWN]: { name: 'town', type: 'text' },
      [EGO_AGE]: { name: 'years_old', type: 'number' },
    },
    dynamicAttributes: {
      [attribute('home')]: {
        name: 'home',
        type: 'text',
        value: named(
          dynamicValueNameFor({
            kind: 'attribute',
            role: 'ego',
            variableId: EGO_TOWN,
          }),
        ),
      },
      [attribute('adult')]: {
        name: 'adult',
        type: 'boolean',
        conditionId: when('adult'),
      },
    },
    conditions: {
      [when('adult')]: oneRule('ego', {
        attribute: EGO_AGE,
        operator: 'GREATER_THAN',
        value: 17,
      }),
    },
  },
  interview: {
    dynamicAttributes: {
      [attribute('network size')]: {
        name: 'network_size',
        type: 'number',
        value: functionResult(use('network size')),
      },
      [attribute('size')]: {
        name: 'size',
        type: 'categorical',
        options: optionsOf('size', 'small', 'large'),
        value: {
          cases: [
            {
              conditionId: when('large'),
              when: 'met',
              value: chosen('size', 'large'),
            },
          ],
          otherwise: chosen('size', 'small'),
        },
      },
      [attribute('day')]: {
        name: 'day',
        type: 'datetime',
        value: functionResult(use('day')),
      },
      [attribute('extra people')]: {
        name: 'extra_people',
        type: 'number',
        value: functionResult(use('extra people')),
      },
    },
    conditions: {
      [when('large')]: oneRule('interview', {
        attribute: attribute('network size'),
        operator: 'GREATER_THAN',
        value: 3,
      }),
    },
    functions: {
      [use('network size')]: {
        function: 'add',
        values: [
          functionResult(use('friends')),
          functionResult(use('families')),
        ],
      },
      [use('friends')]: { function: 'numberOfNodes', nodeType: FRIEND },
      [use('families')]: { function: 'numberOfNodes', nodeType: FAMILY },
      [use('day')]: { function: 'today' },
      [use('extra people')]: {
        function: 'subtract',
        from: interviewValue(attribute('network size')),
        subtract: { number: 5 },
      },
    },
  },
};

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the codebook as a protocol file stores it, whose attribute references have no brand; the first test checks that it is valid
const codebook = storedCodebook as unknown as Codebook;

const ciphertext = [201, 17, 93, 4, 250, 66, 128, 7, 33, 180, 2, 99, 140];

const node = (
  id: string,
  type: string,
  attributes: NcNode[typeof entityAttributesProperty] = {},
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type,
  [entityAttributesProperty]: attributes,
});

const edge = (
  id: string,
  type: string,
  from: string,
  to: string,
  attributes: NcEdge[typeof entityAttributesProperty] = {},
): NcEdge => ({
  [entityPrimaryKeyProperty]: id,
  type,
  from,
  to,
  [entityAttributesProperty]: attributes,
});

// The two node types are interleaved, and one edge leads to a friend and
// another away from one.
const interview: InterviewExportInput = {
  id: 'interview-1',
  participantIdentifier: 'case-1',
  startTime: new Date('2025-01-01T09:00:00Z'),
  // 9 pm on 1 January in Chicago, 4 pm on 2 January in Auckland.
  finishTime: new Date('2025-01-02T03:00:00Z'),
  finishOutcome: 'completed',
  protocolHash: 'protocol-1',
  network: {
    nodes: [
      node('ada', FRIEND, {
        [NAME]: 'Ada',
        // 25 on 2 January, but not on 1 January.
        [BORN]: '2000-01-02',
        [PHONE]: ciphertext,
        [SUPPORT]: ['advice'],
      }),
      node('mum', FAMILY, { [FAMILY_NAME]: 'Mum' }),
      node('bea', FRIEND, { [NAME]: 'Bea', [BORN]: '1950-06-30' }),
      node('dad', FAMILY),
      node('cy', FRIEND),
    ],
    edges: [
      edge('edge-1', KNOWS, 'mum', 'ada', { [YEARS]: 25 }),
      edge('edge-2', LIVES_WITH, 'mum', 'dad'),
      edge('edge-3', KNOWS, 'bea', 'dad', { [YEARS]: 0 }),
      edge('edge-4', KNOWS, 'mum', 'dad'),
    ],
    ego: {
      [entityPrimaryKeyProperty]: 'ego-1',
      [entityAttributesProperty]: { [EGO_TOWN]: 'Lisbon', [EGO_AGE]: 17 },
    },
  },
};

const emptyInterview: InterviewExportInput = {
  ...interview,
  network: {
    nodes: [],
    edges: [],
    ego: {
      [entityPrimaryKeyProperty]: 'ego-1',
      [entityAttributesProperty]: {},
    },
  },
};

const protocolWith = (exported: Codebook): ProtocolExportInput => ({
  hash: 'protocol-1',
  name: 'Study',
  codebook: exported,
  layoutNodeTypes: {},
  ...currentProtocolLanguages,
});

/** The rows of a CSV file, each as a map from header to cell. */
const csvFile = (files: ReadonlyMap<string, string>, ending: string) => {
  const found = [...files].find(([name]) => name.endsWith(ending));
  if (!found) {
    throw new Error(`No ${ending} among ${[...files.keys()].join(', ')}`);
  }
  // No cell here contains a line break.
  const [headerRow = '', ...rows] = found[1].split('\r\n').filter(Boolean);
  const headers = parseCsvRecord(headerRow);
  return {
    headers,
    rows: rows.map((row) => {
      const cells = parseCsvRecord(row);
      return new Map(headers.map((header, index) => [header, cells[index]]));
    }),
  };
};

const cellsOf = (
  { rows }: ReturnType<typeof csvFile>,
  id: string,
  ...columns: string[]
) => {
  const row = rows.find((each) => each.get('networkCanvasUUID') === id);
  if (!row) throw new Error(`No row for ${id}`);
  return columns.map((column) => row.get(column));
};

type Datum = Readonly<{ domain: string; type: string; value: string }>;

/** The keys of a GraphML file, and the data of its graph, nodes and edges by name. */
const graphmlFile = (files: ReadonlyMap<string, string>) => {
  const found = [...files].find(([name]) => name.endsWith('.graphml'));
  if (!found) throw new Error('No GraphML file was written');
  const document = new DOMParser().parseFromString(
    found[1],
    MIME_TYPE.XML_APPLICATION,
  );
  const keys = Array.from(document.getElementsByTagName('key')).map((key) => ({
    id: key.getAttribute('id') ?? '',
    name: key.getAttribute('attr.name') ?? '',
    type: key.getAttribute('attr.type') ?? '',
    domain: key.getAttribute('for') ?? '',
  }));
  const dataOf = (element: Element) =>
    new Map<string, Datum>(
      Array.from(element.getElementsByTagName('data'))
        .filter((datum) => datum.parentNode === element)
        .map((datum) => {
          const declared = keys.filter(
            ({ id }) => id === datum.getAttribute('key'),
          );
          const [key] = declared;
          if (key === undefined || declared.length !== 1) {
            throw new Error(
              `${declared.length} keys for ${datum.getAttribute('key')}`,
            );
          }
          return [
            key.name,
            {
              domain: key.domain,
              type: key.type,
              value: datum.textContent ?? '',
            },
          ];
        }),
    );
  const elementData = (tag: string, id: string) => {
    const data = Array.from(document.getElementsByTagName(tag))
      .map(dataOf)
      .find((each) => each.get('networkCanvasUUID')?.value === id);
    if (!data) throw new Error(`No ${tag} ${id}`);
    return data;
  };
  const [graph] = Array.from(document.getElementsByTagName('graph'));
  if (!graph) throw new Error('No graph');
  return {
    keysNamed: (name: string) =>
      keys
        .filter((key) => key.name === name)
        .map(({ type, domain }) => ({ type, domain })),
    graph: dataOf(graph),
    node: (id: string) => elementData('node', id),
    edge: (id: string) => elementData('edge', id),
  };
};

const exportOf = async (
  exported: InterviewExportInput,
  exportedCodebook = codebook,
) => {
  const { files, result } = await runRecordedExport(
    options,
    [exported],
    protocolWith(exportedCodebook),
  );
  expect(result.failedExports).toEqual([]);
  return { files, warnings: result.warnings };
};

it('uses a codebook that is valid', async () => {
  const result = await validateProtocol(
    {
      name: 'Study',
      schemaVersion: 9,
      localization: { defaultLocale: 'en', locales: ['en'] },
      codebook: storedCodebook,
      stages: [
        {
          id: testObjectId('stage'),
          type: 'FinishSession',
          mode: 'confirmation',
          label: 'Finish',
          content: { en: '# Thank you' },
          finishedContent: { en: '# Thank you' },
          finishLabel: { en: 'Finish' },
          finishConfirmation: { en: 'Finish this interview?' },
          finishFailed: { en: 'The interview could not be finished.' },
          outcome: 'completed',
        },
      ],
    },
    { draft: true },
  );
  expect(result.success ? [] : result.error.issues).toEqual([]);
});

describe('the dynamic attributes in the CSV files', () => {
  let files: ReadonlyMap<string, string> = new Map();
  beforeAll(async () => {
    files = (await exportOf(interview)).files;
  });

  it('puts each in the file of its owner, after the attributes', () => {
    expect(csvFile(files, 'Friend.csv').headers).toEqual([
      'nodeID',
      'networkCanvasEgoUUID',
      'networkCanvasUUID',
      'name',
      'born',
      'phone',
      'support_money',
      'support_advice',
      'shown_name',
      'age',
      'knows_someone',
      'birthday',
      'generation_older',
      'generation_younger',
      'phone_shown',
      'phone_start',
      'has_phone',
      'position',
      'people',
    ]);
    expect(csvFile(files, 'Family.csv').headers).toEqual([
      'nodeID',
      'networkCanvasEgoUUID',
      'networkCanvasUUID',
      'name',
      'position',
      'people',
    ]);
    expect(csvFile(files, 'Knows.csv').headers.slice(-3)).toEqual([
      'years',
      'months',
      'long',
    ]);
    expect(csvFile(files, 'Lives with.csv').headers.slice(-2)).toEqual([
      'networkCanvasTargetUUID',
      'household',
    ]);
    // The participant's own, then the interview's.
    expect(csvFile(files, '_ego.csv').headers.slice(-9)).toEqual([
      'town',
      'years_old',
      'home',
      'adult',
      'network_size',
      'size_small',
      'size_large',
      'day',
      'extra_people',
    ]);
  });

  it('writes a value of each type as an attribute of the type is written', () => {
    const friends = csvFile(files, 'Friend.csv');
    expect(
      cellsOf(
        friends,
        'ada',
        'shown_name',
        'age',
        'birthday',
        'generation_older',
        'generation_younger',
      ),
    ).toEqual(['Ada', '25', '2000-01-02', 'false', 'true']);
    expect(
      cellsOf(friends, 'bea', 'age', 'generation_older', 'generation_younger'),
    ).toEqual(['74', 'true', 'false']);
    // The options of the ordinary categorical attribute beside it.
    expect(cellsOf(friends, 'ada', 'support_money', 'support_advice')).toEqual([
      'false',
      'true',
    ]);
  });

  it('leaves the cells of a dynamic attribute without a value empty', () => {
    expect(
      cellsOf(
        csvFile(files, 'Friend.csv'),
        'cy',
        'shown_name',
        'age',
        'birthday',
        'generation_older',
        'generation_younger',
        'phone_shown',
        'phone_start',
      ),
    ).toEqual(['', '', '', '', '', '', '']);
  });

  it('writes false and 0', () => {
    expect(
      cellsOf(csvFile(files, 'Friend.csv'), 'cy', 'knows_someone', 'has_phone'),
    ).toEqual(['false', 'false']);
    expect(
      cellsOf(csvFile(files, 'Knows.csv'), 'edge-3', 'months', 'long'),
    ).toEqual(['0', 'false']);
    expect(csvFile(files, '_ego.csv').rows[0]?.get('adult')).toBe('false');
    expect(csvFile(files, '_ego.csv').rows[0]?.get('extra_people')).toBe('0');
  });

  it('works out the values of edges, the participant and the interview', () => {
    const knows = csvFile(files, 'Knows.csv');
    expect(cellsOf(knows, 'edge-1', 'months', 'long')).toEqual(['300', 'true']);
    expect(cellsOf(knows, 'edge-4', 'months', 'long')).toEqual(['', 'false']);
    expect(
      cellsOf(csvFile(files, 'Lives with.csv'), 'edge-2', 'household'),
    ).toEqual(['1']);
    const [ego] = csvFile(files, '_ego.csv').rows;
    expect(ego?.get('home')).toBe('Lisbon');
    expect(ego?.get('size_small')).toBe('false');
    expect(ego?.get('size_large')).toBe('true');
    expect(ego?.get('day')).toBe('2025-01-02');
  });

  it('counts the nodes of the whole interview, not of the file', () => {
    // Three friends and two family members.
    expect(csvFile(files, '_ego.csv').rows[0]?.get('network_size')).toBe('5');
    expect(cellsOf(csvFile(files, 'Friend.csv'), 'cy', 'people')).toEqual([
      '5',
    ]);
    expect(cellsOf(csvFile(files, 'Family.csv'), 'dad', 'people')).toEqual([
      '5',
    ]);
  });

  it('reads the edges with the nodes that they joined during the interview', () => {
    const friends = csvFile(files, 'Friend.csv');
    // An edge leads to Ada, one leads away from Bea, and Cy has none.
    expect(cellsOf(friends, 'ada', 'knows_someone')).toEqual(['true']);
    expect(cellsOf(friends, 'bea', 'knows_someone')).toEqual(['true']);
    expect(cellsOf(friends, 'cy', 'knows_someone')).toEqual(['false']);
  });

  it('numbers the nodes of each type in the order in which they were added', () => {
    const friends = csvFile(files, 'Friend.csv');
    const family = csvFile(files, 'Family.csv');
    expect(
      ['ada', 'bea', 'cy'].map((id) => cellsOf(friends, id, 'position')),
    ).toEqual([['1'], ['2'], ['3']]);
    expect(['mum', 'dad'].map((id) => cellsOf(family, id, 'position'))).toEqual(
      [['1'], ['2']],
    );
  });

  it('writes the headers of a network without nodes and edges', async () => {
    const empty = (await exportOf(emptyInterview)).files;
    const [ego] = csvFile(empty, '_ego.csv').rows;
    expect(ego?.get('network_size')).toBe('0');
    expect(ego?.get('home')).toBe('');
    const headers = [...empty]
      .filter(([name]) => name.endsWith('.csv'))
      .flatMap(([, csv]) => parseCsvRecord(csv));
    for (const header of [
      'age',
      'generation_older',
      'knows_someone',
      'position',
      'months',
      'household',
    ]) {
      expect(headers).toContain(header);
    }
  });
});

describe('the dynamic attributes in the GraphML file', () => {
  it('declares a key for each, for the element of its owner', async () => {
    const graphml = graphmlFile((await exportOf(interview)).files);
    expect(graphml.keysNamed('shown_name')).toEqual([
      { type: 'string', domain: 'node' },
    ]);
    expect(graphml.keysNamed('age')).toEqual([{ type: 'int', domain: 'node' }]);
    expect(graphml.keysNamed('birthday')).toEqual([
      { type: 'string', domain: 'node' },
    ]);
    expect(graphml.keysNamed('generation_older')).toEqual([
      { type: 'boolean', domain: 'node' },
    ]);
    expect(graphml.keysNamed('has_phone')).toEqual([
      { type: 'boolean', domain: 'node' },
    ]);
    expect(graphml.keysNamed('months')).toEqual([
      { type: 'int', domain: 'edge' },
    ]);
    expect(graphml.keysNamed('adult')).toEqual([
      { type: 'boolean', domain: 'graph' },
    ]);
    expect(graphml.keysNamed('network_size')).toEqual([
      { type: 'int', domain: 'graph' },
    ]);
  });

  it('writes the values that the CSV files have', async () => {
    const graphml = graphmlFile((await exportOf(interview)).files);
    const valuesIn = (data: Map<string, Datum>, ...names: string[]) =>
      names.map((name) => data.get(name)?.value);
    expect(
      valuesIn(
        graphml.node('ada'),
        'shown_name',
        'age',
        'knows_someone',
        'birthday',
        'generation_older',
        'generation_younger',
        'people',
      ),
    ).toEqual(['Ada', '25', 'true', '2000-01-02', 'false', 'true', '5']);
    expect(valuesIn(graphml.node('dad'), 'people')).toEqual(['5']);
    expect(valuesIn(graphml.edge('edge-3'), 'months', 'long')).toEqual([
      '0',
      'false',
    ]);
    expect(
      valuesIn(
        graphml.graph,
        'home',
        'adult',
        'network_size',
        'size_large',
        'day',
      ),
    ).toEqual(['Lisbon', 'false', '5', 'true', '2025-01-02']);
  });

  it('writes no data for one without a value, but declares its key', async () => {
    const graphml = graphmlFile((await exportOf(interview)).files);
    const data = graphml.node('cy');
    for (const name of [
      'shown_name',
      'age',
      'birthday',
      'generation_older',
      'generation_younger',
      'phone_shown',
    ]) {
      expect(data.has(name)).toBe(false);
      expect(graphml.keysNamed(name)).toHaveLength(1);
    }

    const empty = graphmlFile((await exportOf(emptyInterview)).files);
    expect(empty.keysNamed('age')).toEqual([
      { type: 'double', domain: 'node' },
    ]);
    expect(empty.keysNamed('months')).toEqual([
      { type: 'double', domain: 'edge' },
    ]);
  });
});

describe('a dynamic attribute that reads an encrypted answer', () => {
  it('is written as the answer is, unless it only tests whether there is one', async () => {
    const { files } = await exportOf(interview);
    expect(
      cellsOf(
        csvFile(files, 'Friend.csv'),
        'ada',
        'phone',
        'phone_shown',
        'phone_start',
        'has_phone',
      ),
    ).toEqual(['ENCRYPTED', 'ENCRYPTED', 'ENCRYPTED', 'true']);
    const data = graphmlFile(files).node('ada');
    expect(data.get('phone_shown')?.value).toBe('ENCRYPTED');
    expect(data.get('phone_start')?.value).toBe('ENCRYPTED');
    expect(data.get('has_phone')?.value).toBe('true');
    for (const contents of files.values()) {
      expect(contents.replaceAll(/\s/g, '')).not.toContain('201,17,93');
    }
  });

  it('is written so where only the record of the encryption tells it', async () => {
    const attributes = {
      ...codebook.node?.[FRIEND]?.variables,
      [PHONE]: { name: 'phone', type: 'text' as const },
    };
    const friend = codebook.node?.[FRIEND];
    if (friend === undefined) throw new Error('No node type');
    const { files } = await exportOf(
      {
        ...interview,
        network: {
          ...interview.network,
          nodes: [
            {
              ...node('ada', FRIEND, { [PHONE]: ciphertext }),
              [entitySecureAttributesMeta]: { [PHONE]: { iv: [1, 2, 3] } },
            },
          ],
          edges: [],
        },
      },
      {
        ...codebook,
        node: {
          ...codebook.node,
          [FRIEND]: { ...friend, variables: attributes },
        },
      },
    );
    expect(cellsOf(csvFile(files, 'Friend.csv'), 'ada', 'phone_shown')).toEqual(
      ['ENCRYPTED'],
    );
  });
});

describe("today's date in the dynamic attributes of an export", () => {
  const datesIn = async (timeZone: string, exported: InterviewExportInput) => {
    const before = process.env.TZ;
    process.env.TZ = timeZone;
    try {
      const { files } = await exportOf(exported);
      return {
        day: csvFile(files, '_ego.csv').rows[0]?.get('day'),
        age: cellsOf(csvFile(files, 'Friend.csv'), 'ada', 'age')[0],
        label: graphmlFile(files).node('ada').get('label')?.value,
      };
    } finally {
      // Assigning undefined to process.env stores the string 'undefined'.
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  };

  it.each(['America/Chicago', 'Pacific/Auckland', 'UTC'])(
    'is the day on which the interview finished, in UTC, in the time zone %s',
    async (timeZone) => {
      // The Label shows the same dynamic attribute, and so the same number.
      expect(await datesIn(timeZone, interview)).toEqual({
        day: '2025-01-02',
        age: '25',
        label: 'Ada 25',
      });
    },
  );

  it('is the day on which an unfinished interview started', async () => {
    expect(
      await datesIn('UTC', {
        ...interview,
        finishTime: null,
        finishOutcome: null,
      }),
    ).toEqual({ day: '2025-01-01', age: '24', label: 'Ada 24' });
  });
});

describe('a dynamic attribute whose column has the name of another', () => {
  // Validation refuses these names, but an export must not lose a value.
  const clashing = (
    ego: Record<string, unknown>,
    interviewAttributes: Record<string, unknown>,
  ) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a codebook that validation refuses
    ({
      node: {},
      edge: {},
      ego,
      interview: { dynamicAttributes: interviewAttributes },
    }) as unknown as Codebook;

  it('keeps both values, and reports the renamed column of an interview attribute as one of the participant', async () => {
    const { files, warnings } = await exportOf(
      { ...emptyInterview, network: interview.network },
      {
        ...codebook,
        ...clashing(
          { variables: { [EGO_AGE]: { name: 'age', type: 'number' } } },
          {
            [attribute('interview age')]: {
              name: 'age',
              type: 'number',
              value: { number: 99 },
            },
          },
        ),
        node: undefined,
        edge: undefined,
      },
    );
    const [ego] = csvFile(files, '_ego.csv').rows;
    expect(ego?.get('age')).toBe('17');
    expect(ego?.get('age_2')).toBe('99');
    const { graph } = graphmlFile(files);
    expect(graph.get('age')?.value).toBe('17');
    expect(graph.get('age_2')?.value).toBe('99');
    const renamed = {
      kind: 'column-renamed',
      protocolName: 'Study',
      entity: 'ego',
      variable: 'age',
      column: 'age',
      renamedTo: 'age_2',
    };
    expect(warnings).toHaveLength(2);
    expect(warnings).toEqual(
      expect.arrayContaining([
        { ...renamed, format: 'csv' },
        { ...renamed, format: 'graphml' },
      ]),
    );
  });

  it('is renamed where an option of an ordinary attribute has the name', async () => {
    const { files } = await exportOf(
      {
        ...emptyInterview,
        network: {
          ...emptyInterview.network,
          ego: {
            [entityPrimaryKeyProperty]: 'ego-1',
            [entityAttributesProperty]: {
              [SUPPORT]: ['money'],
              [EGO_TOWN]: 'Lisbon',
            },
          },
        },
      },
      clashing(
        {
          variables: {
            [SUPPORT]: {
              name: 'support',
              type: 'categorical',
              options: optionsOf('support', 'money', 'advice'),
            },
          },
          dynamicAttributes: {
            [attribute('support money')]: {
              name: 'support_money',
              type: 'number',
              value: { number: 40 },
            },
          },
        },
        {},
      ),
    );
    const [ego] = csvFile(files, '_ego.csv').rows;
    expect(ego?.get('support_money')).toBe('true');
    expect(ego?.get('support_money_2')).toBe('40');
  });
});

describe('the Label of a node beside a dynamic attribute', () => {
  it('does not find a dynamic attribute by its name', async () => {
    const CALLED = testVariableId('called');
    const { files } = await exportOf(
      {
        ...interview,
        network: {
          ...interview.network,
          nodes: [node('ada', FRIEND, { [CALLED]: 'Ada' })],
          edges: [],
        },
      },
      {
        node: {
          // The starting Label, which looks for an attribute called "name".
          [FRIEND]: {
            ...nodeTypeFixture({
              name: 'Friend',
              variables: { [CALLED]: { name: 'called', type: 'text' } },
            }),
            dynamicAttributes: {
              [attribute('full name')]: {
                name: 'full name',
                type: 'text',
                value: nodeAttribute(CALLED),
              },
            },
          },
        },
      },
    );
    const data = graphmlFile(files).node('ada');
    // An `attr.name` has no spaces.
    expect(data.get('full_name')?.value).toBe('Ada');
    expect(data.get('label')?.value).toBe('Node 1');
  });
});

describe('a dynamic attribute that cannot be worked out', () => {
  it('fails the interview that has it, and not the others', async () => {
    const BROKEN = testTypeId('broken');
    const { files, result } = await runRecordedExport(
      options,
      [
        {
          ...interview,
          id: 'interview-broken',
          network: { ...interview.network, nodes: [node('x', BROKEN)] },
        },
        interview,
      ],
      protocolWith({
        ...codebook,
        node: {
          ...codebook.node,
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a definition of a type that does not exist, which validation refuses
          [BROKEN]: {
            ...nodeTypeFixture({ name: 'Broken' }),
            dynamicAttributes: {
              [attribute('broken')]: { name: 'broken', type: 'duration' },
            },
          } as unknown as NonNullable<Codebook['node']>[string],
        },
      }),
    );
    expect(
      result.failedExports.map((failure) => [failure.kind, failure.sessionId]),
    ).toEqual([['session-processing', 'interview-broken']]);
    expect(cellsOf(csvFile(files, 'Friend.csv'), 'ada', 'shown_name')).toEqual([
      'Ada',
    ]);
  });
});
