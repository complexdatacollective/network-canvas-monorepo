import { DOMParser, MIME_TYPE } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  DEFAULT_NODE_LABEL_WORDING,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  functionName,
  nodeTypeFixture,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  ncUUIDProperty,
} from '@codaco/shared-consts';

import { exportOptions } from '../formatters/__tests__/namesFixture';
import type {
  CurrentProtocolExportInput,
  InterviewExportInput,
} from '../input';
import type { ExportOptions } from '../options';
import { runRecordedExport, withTimeZone } from './exportHarness';
import { testObjectId, testTypeId, testVariableId } from './testIds';

const options: ExportOptions = { ...exportOptions(false), exportCSV: false };

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NAME = testVariableId('name');

const codebook: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      variables: { [NAME]: { name: 'name', type: 'text' } },
    }),
    [PLACE]: nodeTypeFixture({ name: 'Place' }),
  },
};

const node = (
  id: string,
  type: string,
  attributes: Record<string, string> = {},
) => ({
  [entityPrimaryKeyProperty]: id,
  type,
  [entityAttributesProperty]: attributes,
});

// The nodes in the order they were added, the two types interleaved.
const interview: InterviewExportInput = {
  id: 'interview-1',
  participantIdentifier: 'case-1',
  startTime: new Date('2025-01-01'),
  finishTime: new Date('2025-01-02'),
  finishOutcome: 'completed',
  protocolHash: 'protocol-1',
  network: {
    nodes: [
      node('person-1', PERSON, { [NAME]: 'Ada' }),
      node('place-1', PLACE),
      node('person-2', PERSON),
      node('person-3', PERSON),
    ],
    edges: [],
    ego: {
      [entityPrimaryKeyProperty]: 'ego-1',
      [entityAttributesProperty]: {},
    },
  },
};

type LabelInputs = Partial<
  Pick<CurrentProtocolExportInput, 'codebook' | 'localization'>
>;

/**
 * The GraphML label of each node the export writes, by its id, and the
 * warnings it gives.
 */
const exportOf = async (
  protocol: LabelInputs,
  exported: InterviewExportInput = interview,
) => {
  const input: CurrentProtocolExportInput = {
    hash: 'protocol-1',
    name: 'Study',
    codebook,
    layoutNodeTypes: {},
    localization: { defaultLocale: 'en', locales: ['en'] },
    ...protocol,
  };
  const { files, result } = await runRecordedExport(options, [exported], input);
  const [graphml] = [...files.values()];
  if (graphml === undefined) throw new Error('No GraphML file was written');
  const document = new DOMParser().parseFromString(
    graphml,
    MIME_TYPE.XML_APPLICATION,
  );
  const labels = Object.fromEntries(
    Array.from(document.getElementsByTagName('node')).map((element) => {
      const data = new Map(
        Array.from(element.getElementsByTagName('data')).map((datum) => [
          datum.getAttribute('key'),
          datum.textContent,
        ]),
      );
      return [data.get(ncUUIDProperty), data.get('label') ?? null];
    }),
  );
  return { labels, warnings: result.warnings };
};

const exportedLabels = async (
  protocol: LabelInputs,
  exported: InterviewExportInput = interview,
) => (await exportOf(protocol, exported)).labels;

// The starting Label in English and French, as a node type that was created
// in a protocol with both languages stores it.
const bilingualCodebook: Codebook = {
  node: Object.fromEntries(
    Object.entries(codebook.node ?? {}).map(([type, definition]) => [
      type,
      withDefaultNodeLabel(definition, {
        en: DEFAULT_NODE_LABEL_WORDING.en,
        fr: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Nœud {number}}}}}',
      }),
    ]),
  ),
};

describe('the GraphML label an export writes for each node', () => {
  it('numbers each node among the nodes of its type, in the order they were added', async () => {
    expect(await exportedLabels({})).toEqual({
      'person-1': 'Ada',
      'place-1': 'Node 1',
      'person-2': 'Node 2',
      'person-3': 'Node 3',
    });
  });

  it("is in the protocol's default language", async () => {
    expect(
      await exportedLabels({
        codebook: bilingualCodebook,
        localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
      }),
    ).toMatchObject({ 'place-1': 'Nœud 1', 'person-2': 'Nœud 2' });
    expect(
      await exportedLabels({
        codebook: bilingualCodebook,
        localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
      }),
    ).toMatchObject({ 'place-1': 'Node 1', 'person-2': 'Node 2' });
  });

  it('is not written for a node whose Label comes out blank', async () => {
    const { labels, warnings } = await exportOf({
      codebook: {
        node: {
          [PERSON]: {
            ...nodeTypeFixture({
              variables: { [NAME]: { name: 'name', type: 'text' } },
            }),
            label: {
              en: `{${attributeName('node', NAME)}}`,
            },
          },
          [PLACE]: nodeTypeFixture({ name: 'Place' }),
        },
      },
    });
    expect(labels).toEqual({
      'person-1': 'Ada',
      'place-1': 'Node 1',
      'person-2': null,
      'person-3': null,
    });
    expect(warnings).toEqual([]);
  });
});

describe('a GraphML label that chooses its words by the edges of the node', () => {
  const KNOWS = testTypeId('knows');
  const CLOSE = testVariableId('close');
  const CONNECTED = testObjectId('condition connected');
  const CLOSE_TO_SOMEONE = testObjectId('condition close to someone');
  const TWO_EDGES = testObjectId('condition two edges');
  const MOST_EDGES = testObjectId('condition most edges');
  const PEOPLE_KNOWN = testObjectId('function people known');
  const EDGES = testObjectId('function edges');
  const select = (conditionId: string, yes: string, no: string) =>
    `{${conditionName(conditionId)}, select, true {${yes}} other {${no}}}`;
  const condition = (
    id: string,
    ruleOptions: Record<string, string | number | boolean>,
  ) => ({
    about: 'node' as const,
    rules: [
      {
        type: 'edge' as const,
        id: testObjectId(`rule of ${id}`),
        options: ruleOptions,
      },
    ],
  });

  const functionCondition = (
    id: string,
    ruleOptions: Record<string, string | number>,
  ) => ({
    rules: [
      {
        type: 'function' as const,
        id: testObjectId(`rule of ${id}`),
        options: ruleOptions,
      },
    ],
  });

  const edgeCodebook = {
    node: {
      [PERSON]: {
        ...nodeTypeFixture(),
        label: {
          en: [
            select(CONNECTED, 'Connected', 'Isolated'),
            select(CLOSE_TO_SOMEONE, 'close', 'not close'),
            select(TWO_EDGES, 'two', 'not two'),
            select(MOST_EDGES, 'most', 'not most'),
            `{${functionName(EDGES)}}`,
          ].join(', '),
        },
        functions: {
          [PEOPLE_KNOWN]: {
            function: 'numberOfEdges',
            about: 'node',
            edgeType: KNOWS,
          },
          [EDGES]: { function: 'numberOfEdges', about: 'node' },
        },
        conditions: {
          [CONNECTED]: condition(CONNECTED, {
            type: KNOWS,
            operator: 'EXISTS',
          }),
          [CLOSE_TO_SOMEONE]: condition(CLOSE_TO_SOMEONE, {
            type: KNOWS,
            attribute: CLOSE,
            operator: 'EXACTLY',
            value: true,
          }),
          [TWO_EDGES]: functionCondition(TWO_EDGES, {
            function: PEOPLE_KNOWN,
            operator: 'EXACTLY',
            value: 2,
          }),
          [MOST_EDGES]: functionCondition(MOST_EDGES, {
            function: EDGES,
            operator: 'MOST',
          }),
        },
      },
    },
    edge: {
      [KNOWS]: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: { [CLOSE]: { name: 'close', type: 'boolean' } },
      },
    },
  } as unknown as Codebook;

  const edge = (id: string, from: string, to: string, close: boolean) => ({
    [entityPrimaryKeyProperty]: id,
    type: KNOWS,
    from,
    to,
    [entityAttributesProperty]: { [CLOSE]: close },
  });

  // The export renumbers the nodes and edges, and writes each edge's ends as
  // the new numbers; the Labels are read as the interview read them.
  const connected: InterviewExportInput = {
    ...interview,
    network: {
      ...interview.network,
      nodes: [
        node('person-1', PERSON),
        node('person-2', PERSON),
        node('person-3', PERSON),
        node('person-4', PERSON),
      ],
      edges: [
        edge('edge-1', 'person-1', 'person-2', true),
        edge('edge-2', 'person-3', 'person-1', false),
      ],
    },
  };

  it('is read with the edges that join the node to others in the interview', async () => {
    expect(await exportedLabels({ codebook: edgeCodebook }, connected)).toEqual(
      {
        'person-1': 'Connected, close, two, most, 2',
        'person-2': 'Connected, close, not two, not most, 1',
        'person-3': 'Connected, not close, not two, not most, 1',
        'person-4': 'Isolated, not close, not two, not most, 0',
      },
    );
  });
});

describe("a GraphML label that shows Today's date", () => {
  const TODAY = testObjectId('today');
  const datedCodebook: Codebook = {
    node: {
      [PERSON]: {
        ...nodeTypeFixture({
          variables: { [NAME]: { name: 'name', type: 'text' } },
        }),
        label: {
          en: `{${attributeName('node', NAME)}} (seen {${functionName(TODAY)}})`,
        },
        functions: { [TODAY]: { function: 'today' } },
      },
    },
  };

  // Finished at 9 pm on 1 January in Chicago, 3 am on 2 January in UTC.
  const lateEvening: InterviewExportInput = {
    ...interview,
    startTime: new Date('2025-01-02T01:00:00Z'),
    finishTime: new Date('2025-01-02T03:00:00Z'),
    network: {
      ...interview.network,
      nodes: [node('person-1', PERSON, { [NAME]: 'Ada' })],
    },
  };

  const labelIn = (timeZone: string) =>
    withTimeZone(
      timeZone,
      async () =>
        (await exportedLabels({ codebook: datedCodebook }, lateEvening))[
          'person-1'
        ],
    );

  it('shows the date of the interview in UTC, wherever the export runs', async () => {
    expect(await labelIn('America/Chicago')).toBe('Ada (seen January 2, 2025)');
    expect(await labelIn('Pacific/Auckland')).toBe(
      'Ada (seen January 2, 2025)',
    );
    expect(await labelIn('UTC')).toBe('Ada (seen January 2, 2025)');
  });
});
