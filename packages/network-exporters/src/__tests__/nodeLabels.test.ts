import { DOMParser, MIME_TYPE } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  ncUUIDProperty,
} from '@codaco/shared-consts';

import type {
  CurrentProtocolExportInput,
  InterviewExportInput,
  ProtocolExportInput,
} from '../input';
import type { ExportOptions } from '../options';
import { runRecordedExport } from './exportHarness';
import { suppliedWording } from './suppliedWordingFixture';
import { testObjectId, testTypeId, testVariableId } from './testIds';

const options: ExportOptions = {
  exportGraphML: true,
  exportCSV: false,
  globalOptions: {
    useScreenLayoutCoordinates: false,
    screenLayoutHeight: 1080,
    screenLayoutWidth: 1920,
  },
};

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
  Pick<
    CurrentProtocolExportInput,
    'codebook' | 'localization' | 'interfaceText' | 'suppliedWording'
  >
>;

/**
 * The GraphML label of each node the export writes, by its id, and the
 * warnings it gives.
 */
const exportOf = async (
  protocol: LabelInputs,
  exported: InterviewExportInput = interview,
) => {
  const input = {
    hash: 'protocol-1',
    name: 'Study',
    codebook,
    localization: { defaultLocale: 'en', locales: ['en'] },
    ...protocol,
  };
  const { files, result } = await runRecordedExport(
    options,
    [exported],
    // A host written in JavaScript can leave out what the type requires.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the export is given exactly what such a host would give it
    input as ProtocolExportInput,
  );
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

describe('the GraphML label an export writes for each node', () => {
  it('numbers each node among the nodes of its type, in the order they were added', async () => {
    expect(await exportedLabels({ suppliedWording })).toEqual({
      'person-1': 'Ada',
      'place-1': 'Node 1',
      'person-2': 'Node 2',
      'person-3': 'Node 3',
    });
  });

  it("is in the protocol's default language, worded as the protocol words it", async () => {
    expect(
      await exportedLabels({
        localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
        suppliedWording,
      }),
    ).toMatchObject({ 'place-1': 'Nœud 1', 'person-2': 'Nœud 2' });
    expect(
      await exportedLabels({
        localization: { defaultLocale: 'fr', locales: ['en', 'fr'] },
        interfaceText: {
          messages: {
            defaultNodeLabel: {
              en: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Person {number}}}}}',
              fr: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Personne {number}}}}}',
            },
          },
        },
        suppliedWording,
      }),
    ).toMatchObject({ 'place-1': 'Personne 1', 'person-2': 'Personne 2' });
  });

  // With neither the protocol's wording of the default Label nor Network
  // Canvas's, the default Label has no words to show. The type requires the
  // wording, but a host written in JavaScript can leave it out, and is told.
  it('is not written for a node whose Label has no words, and the export warns of it', async () => {
    const { labels, warnings } = await exportOf({});
    expect(labels).toEqual({
      'person-1': null,
      'place-1': null,
      'person-2': null,
      'person-3': null,
    });
    expect(warnings).toEqual([
      {
        kind: 'node-label-unworded',
        protocolName: 'Study',
        nodeTypeName: 'Person',
      },
      {
        kind: 'node-label-unworded',
        protocolName: 'Study',
        nodeTypeName: 'Place',
      },
    ]);
  });

  it('gives no warning when the protocol words the default Label itself', async () => {
    const { labels, warnings } = await exportOf({
      interfaceText: {
        messages: {
          defaultNodeLabel: {
            en: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Person {number}}}}}',
          },
        },
      },
    });
    expect(labels).toMatchObject({ 'person-1': 'Ada', 'place-1': 'Person 1' });
    expect(warnings).toEqual([]);
  });

  it('gives no warning when Network Canvas words the default Label', async () => {
    expect((await exportOf({ suppliedWording })).warnings).toEqual([]);
  });
});

describe('a GraphML label that chooses its words by the edges of the node', () => {
  const KNOWS = testTypeId('knows');
  const CLOSE = testVariableId('close');
  const CONNECTED = testObjectId('condition connected');
  const CLOSE_TO_SOMEONE = testObjectId('condition close to someone');
  const TWO_EDGES = testObjectId('condition two edges');
  const MOST_EDGES = testObjectId('condition most edges');
  const select = (conditionId: string, yes: string, no: string) =>
    `{${dynamicValueNameFor({ kind: 'condition', conditionId })}, select, true {${yes}} other {${no}}}`;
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
          ].join(', '),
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
          [TWO_EDGES]: condition(TWO_EDGES, {
            type: KNOWS,
            count: 'EXACTLY',
            value: 2,
          }),
          [MOST_EDGES]: condition(MOST_EDGES, { count: 'MOST' }),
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
    expect(
      await exportedLabels(
        { codebook: edgeCodebook, suppliedWording },
        connected,
      ),
    ).toEqual({
      'person-1': 'Connected, close, two, most',
      'person-2': 'Connected, close, not two, not most',
      'person-3': 'Connected, not close, not two, not most',
      'person-4': 'Isolated, not close, not two, not most',
    });
  });
});

describe("a GraphML label that shows Today's date", () => {
  const datedCodebook: Codebook = {
    node: {
      [PERSON]: {
        ...nodeTypeFixture({
          variables: { [NAME]: { name: 'name', type: 'text' } },
        }),
        label: {
          en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NAME })}} (seen {now})`,
        },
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

  const labelIn = async (timeZone: string) => {
    const before = process.env.TZ;
    process.env.TZ = timeZone;
    try {
      return (
        await exportedLabels(
          { codebook: datedCodebook, suppliedWording },
          lateEvening,
        )
      )['person-1'];
    } finally {
      // Assigning undefined to process.env stores the string 'undefined'.
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  };

  it('shows the date of the interview in UTC, wherever the export runs', async () => {
    expect(await labelIn('America/Chicago')).toBe('Ada (seen January 2, 2025)');
    expect(await labelIn('Pacific/Auckland')).toBe(
      'Ada (seen January 2, 2025)',
    );
    expect(await labelIn('UTC')).toBe('Ada (seen January 2, 2025)');
  });
});
