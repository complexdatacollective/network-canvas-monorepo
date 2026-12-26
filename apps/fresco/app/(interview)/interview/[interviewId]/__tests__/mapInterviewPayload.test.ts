import { SuperJSON } from 'superjson';
import { describe, expect, it } from 'vitest';

import { createInitialNetwork } from '@codaco/interview/contract';
import { COMPATIBLE_PROTOCOL_SCHEMA_VERSION } from '@codaco/interview/protocol-schema-version';
import {
  validateProtocol,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '@codaco/protocol-validation/testing';
import {
  encryptedNetwork,
  schema8EncryptedNetwork,
} from '~/lib/__tests__/encryptedNetworks';
import type { GetInterviewByIdQuery } from '~/queries/interviews';

import {
  mapInterviewForViewer,
  mapInterviewPayload,
} from '../mapInterviewPayload';

type Source = NonNullable<GetInterviewByIdQuery>;
type StoredProtocol = Partial<
  Pick<
    Source['protocol'],
    'stages' | 'codebook' | 'localization' | 'interfaceText' | 'experiments'
  >
>;

/**
 * A minimal interview row shaped exactly as `getInterviewById` returns it, with
 * every JSON column (the interview's and its protocol's) exactly as stored.
 */
function makeSource(
  schemaVersion: number,
  stored: Partial<Pick<Source, 'network' | 'stageMetadata'>> = {},
  storedProtocol: StoredProtocol = {},
): Source {
  return {
    id: 'interview-1',
    startTime: new Date('2026-01-01T00:00:00.000Z'),
    finishTime: null,
    exportTime: null,
    lastUpdated: new Date('2026-01-02T00:00:00.000Z'),
    network: {
      nodes: [],
      edges: [],
      ego: { _uid: 'ego-1', attributes: {} },
    },
    participantId: 'participant-1',
    protocolId: 'protocol-1',
    currentStep: 3,
    stageMetadata: null,
    isSynthetic: false,
    syncRevision: 7,
    finishStageId: null,
    finishOutcome: null,
    protocol: {
      id: 'protocol-1',
      hash: 'abc123',
      name: 'Test Protocol',
      schemaVersion,
      description: null,
      importedAt: new Date('2026-01-01T00:00:00.000Z'),
      stages: [],
      codebook: { node: {}, edge: {} },
      localization: { defaultLocale: 'en', locales: ['en'] },
      interfaceText: null,
      experiments: {},
      lineageId: null,
      assets: [],
      ...storedProtocol,
    },
    ...stored,
  };
}

function mapReady(source: Source) {
  const result = mapInterviewPayload(source);
  if (!result.success)
    throw new Error(`Expected a readable interview: ${String(result.error)}`);
  return result;
}

describe('mapInterviewPayload', () => {
  it('stamps the payload with the protocol row’s own schema version', () => {
    const { payload, initialStep } = mapReady(
      makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION),
    );

    expect(payload.protocol.schemaVersion).toBe(
      COMPATIBLE_PROTOCOL_SCHEMA_VERSION,
    );
    expect(payload.protocol.hash).toBe('abc123');
    expect(initialStep).toBe(3);
  });

  it('carries the row’s stored sync revision through, so writes are numbered from it', () => {
    // Numbering from zero instead would make every write a reloaded tab makes
    // older than what is stored, and the endpoint would discard all of them.
    const { initialSyncRevision } = mapReady(
      makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION),
    );

    expect(initialSyncRevision).toBe(7);
  });

  it('keeps the URL of a resource whose ID is __proto__', () => {
    const source = makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION);
    source.protocol.assets = [
      {
        assetId: '__proto__',
        name: 'Photo',
        type: 'image',
        url: 'https://files.example/photo.jpg',
        value: null,
      },
    ];

    const { assetUrls } = mapReady(source);

    expect(Object.keys(assetUrls)).toEqual(['__proto__']);
    expect(assetUrls['__proto__']).toBe('https://files.example/photo.jpg');
  });

  it('gives no address for an API key, even when its row has one', () => {
    const source = makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION);
    source.protocol.assets = ['image', 'apikey'].map((type) => ({
      assetId: type,
      name: 'Resource',
      type,
      url: `/api/assets/${type}`,
      value: null,
    }));

    const { assetUrls } = mapReady(source);

    expect(assetUrls).toEqual({ image: '/api/assets/image' });
  });

  it('offers every declared locale, with its text direction', () => {
    const source = makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION);
    const { payload } = mapReady({
      ...source,
      protocol: {
        ...source.protocol,
        localization: { defaultLocale: 'fr', locales: ['fr', 'en', 'ar'] },
      },
    });

    expect(payload.session.localeOptions).toEqual([
      expect.objectContaining({ locale: 'fr', direction: 'ltr' }),
      expect.objectContaining({ locale: 'en', direction: 'ltr' }),
      expect.objectContaining({ locale: 'ar', direction: 'rtl' }),
    ]);
    expect(payload.protocol.localization).toEqual({
      defaultLocale: 'fr',
      locales: ['fr', 'en', 'ar'],
    });
  });

  it('hands the interview the shared wording the protocol holds', () => {
    const interfaceText = {
      validation: { required: { en: 'Please answer this first.' } },
    };
    const source = makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION);
    const { payload } = mapReady({
      ...source,
      protocol: { ...source.protocol, interfaceText },
    });

    expect(payload.protocol.interfaceText).toEqual(interfaceText);
  });

  it('hands the interview no shared wording for a protocol that holds none', () => {
    const { payload } = mapReady(
      makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION),
    );

    expect(payload.protocol.interfaceText).toBeUndefined();
  });

  it('hands the interview no language: the language shown is not interview data', () => {
    const { payload } = mapReady(
      makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION),
    );

    expect(payload.session).not.toHaveProperty('localePreference');
    expect(payload.session).not.toHaveProperty('locale');
  });

  it('carries a finished interview’s finish stage into the session', () => {
    const source = makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION);
    const { payload } = mapReady({
      ...source,
      finishTime: new Date('2026-01-03T00:00:00.000Z'),
      finishStageId: 'finish-ineligible',
      finishOutcome: 'ineligible',
    });

    expect(payload.session.finishTime).toBe('2026-01-03T00:00:00.000Z');
    expect(payload.session.finishStageId).toBe('finish-ineligible');
  });

  it('leaves the finish stage null for an interview finished before one was recorded', () => {
    const source = makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION);
    const { payload } = mapReady({
      ...source,
      finishTime: new Date('2026-01-03T00:00:00.000Z'),
    });

    expect(payload.session.finishStageId).toBeNull();
  });

  // The deploy migration leaves a protocol it cannot migrate in place, so the
  // page must be able to tell the participant it cannot be opened rather than
  // fail with an application error.
  it('reports a protocol row stored below the compatible version as unreadable rather than mislabelling it', () => {
    const staleVersion = COMPATIBLE_PROTOCOL_SCHEMA_VERSION - 1;

    const result = mapInterviewPayload(makeSource(staleVersion));

    expect(result).toMatchObject({ success: false, unreadable: 'protocol' });
    expect(result.success ? undefined : String(result.error)).toMatch(
      new RegExp(
        `Test Protocol.+protocol-1.+${staleVersion}.+${COMPATIBLE_PROTOCOL_SCHEMA_VERSION}`,
        's',
      ),
    );
  });

  it('reports a protocol row stored above the compatible version as unreadable', () => {
    const result = mapInterviewPayload(
      makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION + 1),
    );

    expect(result).toMatchObject({ success: false, unreadable: 'protocol' });
    expect(result.success ? undefined : String(result.error)).toMatch(
      /must be migrated/,
    );
  });

  describe('stored participant data', () => {
    // Still holds the participant's answers, but no longer parses: a node
    // attribute holding a nested object.
    const unreadableNetwork = {
      nodes: [
        {
          _uid: 'node-1',
          type: 'person',
          attributes: { name: 'Ada', invalid: { nested: 'value' } },
        },
      ],
      edges: [],
      ego: { _uid: 'ego-1', attributes: {} },
    };

    it('refuses to start from a stored network it cannot read, rather than from an empty one', () => {
      const result = mapInterviewPayload(
        makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, {
          network: unreadableNetwork,
        }),
      );

      expect(result).toMatchObject({ success: false, unreadable: 'session' });
      expect(result).not.toHaveProperty('payload');
    });

    it('refuses to start from stored stage metadata it cannot read', () => {
      const result = mapInterviewPayload(
        makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, {
          stageMetadata: { 'stage-1': 'not a list of answers' },
        }),
      );

      expect(result).toMatchObject({ success: false, unreadable: 'session' });
      expect(result).not.toHaveProperty('payload');
    });

    it('refuses a stored network that is missing altogether', () => {
      const result = mapInterviewPayload(
        makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, { network: null }),
      );

      expect(result).toMatchObject({ success: false, unreadable: 'session' });
    });

    it('hands the client the stored network and stage metadata it read', () => {
      const network = {
        nodes: [
          { _uid: 'node-1', type: 'person', attributes: { name: 'Ada' } },
        ],
        edges: [],
        ego: { _uid: 'ego-1', attributes: { age: 42 } },
      };
      const stageMetadata = { 'stage-1': [[0, 'node-1', 'node-2', false]] };

      const { payload } = mapReady(
        makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, {
          network,
          stageMetadata,
        }),
      );

      expect(payload.session.network).toEqual(network);
      expect(payload.session.stageMetadata).toEqual(stageMetadata);
    });

    it('starts without stage metadata when none is stored', () => {
      const { payload } = mapReady(
        makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, { stageMetadata: null }),
      );

      expect(payload.session.stageMetadata).toBeUndefined();
    });
  });

  describe('stored protocol', () => {
    // Each of these still holds the researcher's design, but no longer parses.
    // An interview run against an empty stand-in for it would collect nothing,
    // and the participant could finish it believing they had taken part.
    it.each<[string, StoredProtocol]>([
      ['stages', { stages: [{ id: 'stage-1', type: 'NotAnInterface' }] }],
      ['codebook', { codebook: { node: { person: 'not an entity type' } } }],
      ['experiments', { experiments: { notAnExperiment: true } }],
      // Text written only in French, with a language declaration that does
      // not parse: no stand-in declaration (English, say) could describe it,
      // and the interview would fail on the first string it resolved.
      [
        'languages',
        {
          stages: [
            {
              id: '5e2d8c41-7a9b-4f3e-8d1c-0b6a4e2f9c73',
              type: 'Information',
              label: 'Introduction',
              content: { fr: '# Bienvenue' },
            },
          ],
          localization: { defaultLocale: 'fr' },
        },
      ],
    ])(
      'refuses to start from %s it cannot read, rather than from an empty stand-in',
      (_field, storedProtocol) => {
        const result = mapInterviewPayload(
          makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, {}, storedProtocol),
        );

        expect(result).toMatchObject({
          success: false,
          unreadable: 'protocol',
        });
        expect(result).not.toHaveProperty('payload');
      },
    );

    it('refuses a protocol whose stages are missing altogether', () => {
      const result = mapInterviewPayload(
        makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, {}, { stages: null }),
      );

      expect(result).toMatchObject({ success: false, unreadable: 'protocol' });
    });

    it('hands the client the protocol it read', () => {
      const codebook = { node: {}, edge: {}, ego: { variables: {} } };
      // Schema 9 declares no experiments; the setting is kept, empty.
      const experiments = {};

      const { payload } = mapReady(
        makeSource(
          COMPATIBLE_PROTOCOL_SCHEMA_VERSION,
          {},
          { stages: [], codebook, experiments },
        ),
      );

      expect(payload.protocol.stages).toEqual([]);
      expect(payload.protocol.codebook).toEqual(codebook);
      expect(payload.protocol.experiments).toEqual(experiments);
    });

    it('reads a protocol that stores no experiments as having none enabled', () => {
      const { payload } = mapReady(
        makeSource(
          COMPATIBLE_PROTOCOL_SCHEMA_VERSION,
          {},
          { experiments: null },
        ),
      );

      expect(payload.protocol.experiments).toEqual({});
    });
  });

  it.each([
    {
      label: 'IV-only values',
      stored: encryptedNetwork,
    },
    {
      label: 'schema 8 values',
      stored: schema8EncryptedNetwork,
    },
  ])('hands the interview a network with $label unchanged', ({ stored }) => {
    const { payload } = mapReady(
      makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION, { network: stored }),
    );

    expect(payload.session.network).toStrictEqual(stored);
  });
});

/**
 * A finished interview holding answers in every place a payload could carry
 * them: a node, an edge, the ego, and stage metadata. Each value is a marker no
 * other part of the payload contains, so finding one in a serialised payload
 * means the answer was sent.
 */
const FINISH_STAGE_ID = 'a3f6c2d1-8e4b-4c7a-9f2e-1d5b7c9e0a48';
const OTHER_FINISH_STAGE_ID = 'd7b1e9a4-2c6f-4e8d-a3b5-6f0c8e2d4a17';

// The original upload, which the asset route serves without authentication. The
// query does not select it, and no view may carry where it is stored if a row
// has it all the same.
const ORIGINAL_FILE = {
  originalFileKey: 'ORIGINAL_FILE_KEY_SECRET',
  originalFileUrl: 'https://files.example/ORIGINAL_FILE_URL_SECRET.netcanvas',
};

function makeFinishedSource(): NonNullable<GetInterviewByIdQuery> {
  const source = makeSource(COMPATIBLE_PROTOCOL_SCHEMA_VERSION);
  return {
    ...source,
    // Resources whose entries a completed view must not carry either: an API
    // key's value, and the URL that opens a file.
    protocol: {
      ...source.protocol,
      ...ORIGINAL_FILE,
      assets: [
        {
          assetId: 'mapbox',
          name: 'Mapbox key',
          type: 'apikey',
          url: '',
          value: 'APIKEY_SECRET',
        },
        {
          assetId: 'roster',
          name: 'Roster',
          type: 'network',
          url: 'https://files.example/ASSET_URL_SECRET.csv',
          value: null,
        },
      ],
    },
    finishTime: new Date('2026-01-03T00:00:00.000Z'),
    finishStageId: FINISH_STAGE_ID,
    finishOutcome: 'completed',
    network: {
      nodes: [
        {
          _uid: 'node-answer-1',
          type: 'person',
          attributes: { name: 'NODE_ANSWER' },
        },
        {
          _uid: 'node-answer-2',
          type: 'person',
          attributes: { name: 'SECOND_NODE_ANSWER' },
        },
      ],
      edges: [
        {
          _uid: 'edge-answer',
          type: 'friend',
          from: 'node-answer-1',
          to: 'node-answer-2',
          attributes: { closeness: 'EDGE_ANSWER' },
        },
      ],
      ego: { _uid: 'ego-1', attributes: { age: 'EGO_ANSWER' } },
    },
    stageMetadata: {
      'dyad-stage': [[0, 'node-answer-1', 'node-answer-2', true]],
    },
  };
}

function viewReady(
  source: Source,
  viewer: Parameters<typeof mapInterviewForViewer>[1],
) {
  const result = mapInterviewForViewer(source, viewer);
  if (!result.success)
    throw new Error(`Expected a readable interview: ${String(result.error)}`);
  return result;
}

const ANSWER_MARKERS = [
  'node-answer-1',
  'node-answer-2',
  'NODE_ANSWER',
  'edge-answer',
  'EDGE_ANSWER',
  'EGO_ANSWER',
  'dyad-stage',
  'stageMetadata',
  'APIKEY_SECRET',
  'ASSET_URL_SECRET',
  'ORIGINAL_FILE_KEY_SECRET',
  'ORIGINAL_FILE_URL_SECRET',
];

const ORIGINAL_FILE_MARKERS = [
  'ORIGINAL_FILE_KEY_SECRET',
  'ORIGINAL_FILE_URL_SECRET',
  'originalFileKey',
  'originalFileUrl',
];

describe('mapInterviewForViewer', () => {
  // The protocol's original upload is never part of an interview, finished or
  // not, for any viewer: its storage key and URL open the whole .netcanvas
  // archive without authentication.
  it.each([
    { finished: false, researcher: false, freezeCompletedInterviews: true },
    { finished: false, researcher: true, freezeCompletedInterviews: false },
    { finished: true, researcher: false, freezeCompletedInterviews: false },
    { finished: true, researcher: true, freezeCompletedInterviews: true },
    { finished: true, researcher: true, freezeCompletedInterviews: false },
  ])(
    'never sends where the original upload is stored (finished=$finished, researcher=$researcher, freezing=$freezeCompletedInterviews)',
    ({ finished, ...viewer }) => {
      const finishedSource = makeFinishedSource();
      const source = finished
        ? finishedSource
        : {
            ...finishedSource,
            finishTime: null,
            finishStageId: null,
            finishOutcome: null,
          };
      const sent = JSON.stringify(
        SuperJSON.serialize(viewReady(source, viewer)),
      );
      for (const marker of ORIGINAL_FILE_MARKERS) {
        expect(sent).not.toContain(marker);
      }
    },
  );

  it.each([
    { researcher: false, freezeCompletedInterviews: true },
    { researcher: false, freezeCompletedInterviews: false },
    { researcher: true, freezeCompletedInterviews: true },
  ])(
    'sends a finished interview with no answers when researcher=$researcher and freezing=$freezeCompletedInterviews',
    (viewer) => {
      const result = viewReady(makeFinishedSource(), viewer);

      // Serialised as the page hands it to the browser.
      const sent = JSON.stringify(SuperJSON.serialize(result));
      for (const marker of ANSWER_MARKERS) {
        expect(sent).not.toContain(marker);
      }
      // The empty network a new interview starts with, under an ego id of its
      // own.
      expect(result.payload.session.network).toStrictEqual({
        ...createInitialNetwork(),
        ego: { _uid: expect.any(String), attributes: {} },
      });
      expect(result.payload.session.network.ego._uid).not.toBe('ego-1');
      expect(result.payload.session).not.toHaveProperty('stageMetadata');
      expect(result.view).toBe('completed');
      expect(result.payload.protocol.assets).toEqual([]);
      expect(result.assetUrls).toEqual({});
      // What the completed view needs is still there.
      expect(result.payload.session).toMatchObject({
        finishTime: '2026-01-03T00:00:00.000Z',
        finishStageId: FINISH_STAGE_ID,
      });
    },
  );

  it('keeps only the ego values the finished screen it ended on shows', () => {
    const AGE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c01';
    const TOWN = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c02';
    const CLOSING = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c03';
    const OTHER = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c04';
    const NODE_NAME = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c05';
    const ego = (variableId: string) => `{${attributeName('ego', variableId)}}`;
    const finishStage = (id: string, finishedText: string) => ({
      id,
      type: 'FinishSession',
      mode: 'confirmation',
      label: 'Finish',
      // The closing screen, which the completed state never shows.
      content: { en: `# Thank you, ${ego(CLOSING)}` },
      finishedContent: { en: finishedText, fr: `# Merci ${ego(TOWN)}` },
      finishLabel: { en: 'Finish' },
      finishConfirmation: { en: 'Finish this interview?' },
      finishFailed: { en: 'The interview could not be finished.' },
      outcome: 'completed',
    });
    const finished = makeFinishedSource();
    const source: Source = {
      ...finished,
      protocol: {
        ...finished.protocol,
        stages: [
          finishStage(
            FINISH_STAGE_ID,
            `# Done at ${ego(AGE)}, {${attributeName('node', NODE_NAME)}} {ego_constructor}`,
          ),
          finishStage(OTHER_FINISH_STAGE_ID, `# Done ${ego(OTHER)}`),
        ],
      },
      network: {
        nodes: [],
        edges: [],
        ego: {
          _uid: 'ego-1',
          attributes: {
            [AGE]: 'EGO_ANSWER',
            [TOWN]: 'TOWN_ANSWER',
            [CLOSING]: 'CLOSING_ANSWER',
            [OTHER]: 'OTHER_EGO_ANSWER',
          },
        },
      },
    };

    const result = viewReady(source, {
      researcher: false,
      freezeCompletedInterviews: true,
    });

    expect(result.view).toBe('completed');
    // A value any language's version of the finished screen shows is kept.
    expect(result.payload.session.network.ego.attributes).toStrictEqual({
      [AGE]: 'EGO_ANSWER',
      [TOWN]: 'TOWN_ANSWER',
    });
    const sent = JSON.stringify(SuperJSON.serialize(result));
    for (const marker of [
      ...ANSWER_MARKERS.filter((m) => m !== 'EGO_ANSWER'),
      'CLOSING_ANSWER',
      'OTHER_EGO_ANSWER',
    ]) {
      expect(sent).not.toContain(marker);
    }
  });

  // A finish stage whose finished screen shows `finishedText`, with the
  // stage's own conditions and functions.
  const finishStageShowing = (
    finishedText: string,
    { conditions = {}, functions = {} } = {},
  ) => ({
    id: FINISH_STAGE_ID,
    type: 'FinishSession',
    mode: 'confirmation',
    label: 'Finish',
    content: { en: '# Thank you' },
    finishedContent: { en: finishedText },
    finishLabel: { en: 'Finish' },
    finishConfirmation: { en: 'Finish this interview?' },
    finishFailed: { en: 'The interview could not be finished.' },
    outcome: 'completed',
    conditions,
    functions,
  });

  // The ego values a finished interview keeps, whose protocol has
  // `stage` and the participant's codebook definition `ego`.
  const keptEgoValues = (
    stage: ReturnType<typeof finishStageShowing>,
    // The participant's definition, stored as JSON as the codebook is.
    ego: Source['protocol']['codebook'],
    answers: Record<string, string | number>,
  ) => {
    const finished = makeFinishedSource();
    const source: Source = {
      ...finished,
      protocol: {
        ...finished.protocol,
        stages: [stage],
        codebook: { node: {}, edge: {}, ego },
      },
      network: {
        nodes: [],
        edges: [],
        ego: { _uid: 'ego-1', attributes: answers },
      },
    };
    return viewReady(source, {
      researcher: false,
      freezeCompletedInterviews: true,
    }).payload.session.network.ego.attributes;
  };

  const egoDynamic = (id: string) => `{${dynamicAttributeName('ego', id)}}`;
  const egoRule = (attribute: string, ruleId: string) => ({
    rules: [
      {
        type: 'ego',
        id: ruleId,
        options: { attribute, operator: 'GREATER_THAN', value: 17 },
      },
    ],
  });
  const functionRule = (functionId: string, ruleId: string) => ({
    rules: [
      {
        type: 'function',
        id: ruleId,
        options: { function: functionId, operator: 'EXISTS' },
      },
    ],
  });

  it('keeps the ego values that the finished screen’s logic and the participant’s dynamic attributes read', () => {
    const STATUS = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c11';
    const AGE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c12';
    const CHILDREN = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c13';
    const UNREAD = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c14';
    const ADULT = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c21';
    const UNUSED_CONDITION = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c22';
    const KIDS = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c31';
    const UNSHOWN = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c32';

    const kept = keptEgoValues(
      finishStageShowing(
        [
          `{${attributeName('ego', STATUS)}, select, missing {} other {Thanks.}}`,
          `{${conditionName(ADULT)}, select, true {You have ${egoDynamic(KIDS)}.} other {}}`,
        ].join('\n\n'),
        {
          conditions: {
            [ADULT]: egoRule(AGE, '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c41'),
            [UNUSED_CONDITION]: egoRule(
              UNREAD,
              '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c42',
            ),
          },
        },
      ),
      {
        variables: {
          [STATUS]: { name: 'status', type: 'text' },
          [AGE]: { name: 'age', type: 'number' },
          [CHILDREN]: { name: 'children', type: 'number' },
          [UNREAD]: { name: 'unread', type: 'text' },
        },
        dynamicAttributes: {
          [KIDS]: {
            name: 'number of children',
            type: 'number',
            value: { value: attributeName('ego', CHILDREN) },
          },
          // Not shown on the finished screen.
          [UNSHOWN]: {
            name: 'unread copy',
            type: 'text',
            value: { value: attributeName('ego', UNREAD) },
          },
        },
      },
      {
        [STATUS]: 'STATUS_ANSWER',
        [AGE]: 40,
        [CHILDREN]: 2,
        [UNREAD]: 'UNREAD_ANSWER',
      },
    );

    // The value conditional text reads, the one a condition's rule reads, and
    // the one the participant's dynamic attribute reads; not one only an unused
    // condition or an unshown dynamic attribute reads.
    expect(kept).toStrictEqual({
      [STATUS]: 'STATUS_ANSWER',
      [AGE]: 40,
      [CHILDREN]: 2,
    });
  });

  it('keeps the ego values that the cases of a dynamic attribute read, through the dynamic attributes they read in turn', () => {
    const CHILDREN = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c61';
    const NAME = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c62';
    const CITY = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c63';
    const UNREAD = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c64';
    const KIDS = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c71';
    const NAMED = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c72';
    const HAS_CHILDREN = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c73';

    const kept = keptEgoValues(
      finishStageShowing(`Thanks for telling us about ${egoDynamic(KIDS)}.`),
      {
        variables: {
          [CHILDREN]: { name: 'children', type: 'number' },
          [NAME]: { name: 'name', type: 'text' },
          [CITY]: { name: 'city', type: 'text' },
          [UNREAD]: { name: 'unread', type: 'text' },
        },
        conditions: {
          [HAS_CHILDREN]: egoRule(
            CHILDREN,
            '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c74',
          ),
        },
        dynamicAttributes: {
          [KIDS]: {
            name: 'who',
            type: 'text',
            value: {
              cases: [
                {
                  conditionId: HAS_CHILDREN,
                  when: 'met',
                  value: { value: attributeName('ego', NAME) },
                },
              ],
              otherwise: { value: dynamicAttributeName('ego', NAMED) },
            },
          },
          [NAMED]: {
            name: 'named',
            type: 'text',
            value: { value: attributeName('ego', CITY) },
          },
        },
      },
      {
        [CHILDREN]: 1,
        [NAME]: 'NAME_ANSWER',
        [CITY]: 'CITY_ANSWER',
        [UNREAD]: 'UNREAD_ANSWER',
      },
    );

    expect(kept).toStrictEqual({
      [CHILDREN]: 1,
      [NAME]: 'NAME_ANSWER',
      [CITY]: 'CITY_ANSWER',
    });
  });

  it('keeps the ego values that the functions the finished screen and the participant’s dynamic attributes show or compare take', () => {
    const NAME = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c81';
    const CITY = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c82';
    const NICKNAME = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c83';
    const UNREAD = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c84';
    const INITIALS = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c91';
    const FIRST = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c92';
    const NICK_INITIALS = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c93';
    const UNUSED_FUNCTION = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c94';
    const HAS_CITY = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9ca1';
    const HAS_NICKNAME = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9ca2';
    const GREETING = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cb1';

    const kept = keptEgoValues(
      finishStageShowing(
        `Thanks, {${functionName(INITIALS)}}. {${conditionName(HAS_CITY)}, select, true {{${dynamicAttributeName('ego', GREETING)}, select, missing {} true {See you soon.} false {Goodbye.} other {}}} other {}}`,
        {
          conditions: {
            [HAS_CITY]: functionRule(
              FIRST,
              '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cc1',
            ),
          },
          functions: {
            [INITIALS]: {
              function: 'initials',
              from: { value: attributeName('ego', NAME) },
            },
            [FIRST]: {
              function: 'firstLetters',
              from: { value: attributeName('ego', CITY) },
              count: { number: 1 },
            },
            [UNUSED_FUNCTION]: {
              function: 'initials',
              from: { value: attributeName('ego', UNREAD) },
            },
          },
        },
      ),
      {
        variables: {
          [NAME]: { name: 'name', type: 'text' },
          [CITY]: { name: 'city', type: 'text' },
          [NICKNAME]: { name: 'nickname', type: 'text' },
          [UNREAD]: { name: 'unread', type: 'text' },
        },
        conditions: {
          [HAS_NICKNAME]: functionRule(
            NICK_INITIALS,
            '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cc2',
          ),
        },
        functions: {
          [NICK_INITIALS]: {
            function: 'initials',
            from: { value: attributeName('ego', NICKNAME) },
          },
        },
        dynamicAttributes: {
          [GREETING]: {
            name: 'has a nickname',
            type: 'boolean',
            conditionId: HAS_NICKNAME,
          },
        },
      },
      {
        [NAME]: 'NAME_ANSWER',
        [CITY]: 'CITY_ANSWER',
        [NICKNAME]: 'NICKNAME_ANSWER',
        [UNREAD]: 'UNREAD_ANSWER',
      },
    );

    // The value the stage's function shows, the one its condition's function
    // compares, and the one the participant's own condition compares through
    // the participant's function; not one only an unused function takes.
    expect(kept).toStrictEqual({
      [NAME]: 'NAME_ANSWER',
      [CITY]: 'CITY_ANSWER',
      [NICKNAME]: 'NICKNAME_ANSWER',
    });
  });

  it('keeps as many nodes as the finished screen counts, directly or through a dynamic attribute, with none of their answers', () => {
    const COUNT = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cd1';
    const EGO_COUNT = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cd2';
    const PLACES = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cd3';
    const PERSON = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cd4';
    const PLACE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cd5';
    const finished = makeFinishedSource();
    const source: Source = {
      ...finished,
      protocol: {
        ...finished.protocol,
        stages: [
          finishStageShowing(
            `You named {${functionName(COUNT)}} people. ${egoDynamic(PLACES)}`,
            {
              functions: {
                [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
              },
            },
          ),
        ],
        codebook: {
          node: {
            [PERSON]: {
              name: 'person',
              ...defaultNodeLabel(englishNodeLabelWording()),
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
            },
            [PLACE]: {
              name: 'place',
              ...defaultNodeLabel(englishNodeLabelWording()),
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
            },
          },
          edge: {},
          ego: {
            functions: {
              [EGO_COUNT]: { function: 'numberOfNodes', nodeType: PLACE },
            },
            dynamicAttributes: {
              [PLACES]: {
                name: 'places',
                type: 'number',
                value: { value: functionName(EGO_COUNT) },
              },
            },
          },
        },
      },
      network: {
        edges: [],
        ego: { _uid: 'ego-1', attributes: {} },
        nodes: [
          {
            _uid: 'person-1',
            type: PERSON,
            attributes: { name: 'NODE_ANSWER' },
          },
          { _uid: 'person-2', type: PERSON, attributes: {} },
          {
            _uid: 'place-1',
            type: PLACE,
            attributes: { name: 'PLACE_ANSWER' },
          },
          { _uid: 'other-1', type: 'other', attributes: {} },
        ],
      },
    };

    const { nodes } = viewReady(source, {
      researcher: false,
      freezeCompletedInterviews: true,
    }).payload.session.network;

    // Two people, counted by the stage's own function; one place, counted by
    // the participant's dynamic attribute; no node of a type nothing counts.
    expect(nodes.map(({ type }) => type)).toEqual([PERSON, PERSON, PLACE]);
    for (const node of nodes) {
      expect(node.attributes).toEqual({});
      expect(['person-1', 'person-2', 'place-1']).not.toContain(node._uid);
    }
  });

  // The nodes and answers that a finished interview keeps, whose protocol has
  // `stage`, `interfaceText` and dynamic attributes of the interview: the
  // number of people, and whether there are any.
  const keptOf = (
    stage: ReturnType<typeof finishStageShowing>,
    interfaceText: Source['protocol']['interfaceText'],
  ) => {
    const finished = makeFinishedSource();
    const nodeType = (name: string) => ({
      name,
      ...defaultNodeLabel(englishNodeLabelWording()),
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
    });
    const source: Source = {
      ...finished,
      protocol: {
        ...finished.protocol,
        localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
        interfaceText,
        stages: [stage],
        codebook: {
          node: {
            [INTERVIEW_PERSON]: nodeType('person'),
            [INTERVIEW_PLACE]: nodeType('place'),
          },
          edge: {},
          interview: {
            dynamicAttributes: {
              [PEOPLE]: {
                name: 'people',
                type: 'number',
                value: { value: functionName(PEOPLE_COUNT) },
              },
              [ANYONE]: {
                name: 'anyone',
                type: 'boolean',
                conditionId: HAS_PEOPLE,
              },
            },
            conditions: {
              [HAS_PEOPLE]: {
                rules: [
                  {
                    type: 'interview',
                    id: '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9d07',
                    options: {
                      attribute: PEOPLE,
                      operator: 'GREATER_THAN',
                      value: 0,
                    },
                  },
                ],
              },
            },
            functions: {
              [PEOPLE_COUNT]: {
                function: 'numberOfNodes',
                nodeType: INTERVIEW_PERSON,
              },
            },
          },
        },
      },
      network: {
        edges: [],
        ego: { _uid: 'ego-1', attributes: {} },
        nodes: [
          {
            _uid: 'person-1',
            type: INTERVIEW_PERSON,
            attributes: { name: 'NODE_ANSWER' },
          },
          { _uid: 'person-2', type: INTERVIEW_PERSON, attributes: {} },
          { _uid: 'place-1', type: INTERVIEW_PLACE, attributes: {} },
        ],
      },
    };
    const { nodes } = viewReady(source, {
      researcher: false,
      freezeCompletedInterviews: true,
    }).payload.session.network;
    return nodes.map(({ type, attributes }) => ({ type, attributes }));
  };
  const INTERVIEW_PERSON = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9d01';
  const INTERVIEW_PLACE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9d02';
  const PEOPLE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9d03';
  const ANYONE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9d04';
  const HAS_PEOPLE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9d05';
  const PEOPLE_COUNT = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9d06';
  const TWO_PEOPLE = [
    { type: INTERVIEW_PERSON, attributes: {} },
    { type: INTERVIEW_PERSON, attributes: {} },
  ];
  const count = `{${interviewDynamicAttributeName(PEOPLE)}}`;
  const whetherAnyone = `{${interviewDynamicAttributeName(ANYONE)}, select, missing {} true {Some} false {None} other {}}`;

  it.each([
    ['a number that the interview counts', count],
    ['a dynamic attribute of the interview that depends on it', whetherAnyone],
  ])(
    'keeps the nodes counted by %s, on the finished screen and in interface text',
    (_, text) => {
      expect(keptOf(finishStageShowing(`People: ${text}`), null)).toEqual(
        TWO_PEOPLE,
      );
      // In a language that is not the protocol's default one.
      expect(
        keptOf(finishStageShowing('Thank you.'), {
          navigation: { back: { en: 'Back', fr: `Retour ${text}` } },
        }),
      ).toEqual(TWO_PEOPLE);
    },
  );

  it('keeps no nodes for a dynamic attribute of the interview that nothing shows', () => {
    expect(
      keptOf(finishStageShowing('Thank you.'), {
        navigation: { back: { en: 'Back' } },
      }),
    ).toEqual([]);
  });

  it('keeps the nodes that a function counts when another function takes the count as a parameter', () => {
    const LETTERS = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cf1';
    const COUNT = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cf2';
    const PERSON = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9cf3';
    const finished = makeFinishedSource();
    const source: Source = {
      ...finished,
      protocol: {
        ...finished.protocol,
        stages: [
          finishStageShowing(`Code: {${functionName(LETTERS)}}`, {
            functions: {
              [LETTERS]: {
                function: 'firstLetters',
                from: { value: 'protocolName' },
                count: { value: functionName(COUNT) },
              },
              [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
            },
          }),
        ],
        codebook: {
          node: {
            [PERSON]: {
              name: 'person',
              ...defaultNodeLabel(englishNodeLabelWording()),
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
            },
          },
          edge: {},
          ego: {},
        },
      },
      network: {
        edges: [],
        ego: { _uid: 'ego-1', attributes: {} },
        nodes: [
          { _uid: 'person-1', type: PERSON, attributes: {} },
          { _uid: 'person-2', type: PERSON, attributes: {} },
          { _uid: 'other-1', type: 'other', attributes: {} },
        ],
      },
    };

    const { nodes } = viewReady(source, {
      researcher: false,
      freezeCompletedInterviews: true,
    }).payload.session.network;

    expect(nodes.map(({ type }) => type)).toEqual([PERSON, PERSON]);
  });

  it('reads each finish stage’s text with its own functions where the finish stage is not known', () => {
    // Ids of functions are unique only within their owner, so two finish
    // stages may give one id to functions that count different types.
    const COUNT = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9ce1';
    const PERSON = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9ce2';
    const PLACE = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9ce3';
    const counting = (id: string, nodeType: string) => ({
      ...finishStageShowing(`You named {${functionName(COUNT)}}.`, {
        functions: { [COUNT]: { function: 'numberOfNodes', nodeType } },
      }),
      id,
    });
    const nodeType = (name: string) => ({
      name,
      ...defaultNodeLabel(englishNodeLabelWording()),
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
    });
    const finished = makeFinishedSource();
    const source: Source = {
      ...finished,
      // Finished before finish stages were recorded.
      finishStageId: null,
      protocol: {
        ...finished.protocol,
        stages: [
          counting('7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9ce4', PERSON),
          counting('7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9ce5', PLACE),
        ],
        codebook: {
          node: { [PERSON]: nodeType('person'), [PLACE]: nodeType('place') },
          edge: {},
          ego: {},
        },
      },
      network: {
        edges: [],
        ego: { _uid: 'ego-1', attributes: {} },
        nodes: [
          { _uid: 'person-1', type: PERSON, attributes: {} },
          { _uid: 'place-1', type: PLACE, attributes: {} },
        ],
      },
    };

    const { nodes } = viewReady(source, {
      researcher: false,
      freezeCompletedInterviews: true,
    }).payload.session.network;

    expect(nodes.map(({ type }) => type)).toEqual([PERSON, PLACE]);
  });

  // The completed state's network has only the participant's attributes and
  // the nodes the finished screen counts, so its logic can only be judged
  // as the participant saw it while every condition of a finished screen
  // reads only those, which are kept above. A rule
  // about the network (a node's edges, say) must be about a node or edge on
  // screen, and a finish stage shows none: validation refuses it. Should
  // that change, the server must judge such conditions on the stored network.
  const EDGES = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c53';
  it.each([
    {
      reads: 'the edges of a node',
      about: { about: 'node' },
      functions: {},
      rule: { type: 'edge', options: { operator: 'EXISTS' } },
      problem:
        'This condition is about a node, but the wording that uses it does not refer to a node.',
    },
    {
      reads: 'an answer of an edge',
      about: { about: 'edge' },
      functions: {},
      rule: { type: 'edge', options: { attribute: 'x', operator: 'EXISTS' } },
      problem:
        'This condition is about an edge, but the wording that uses it does not refer to an edge.',
    },
    {
      reads: 'how many edges a node has',
      // The function names the node, not the condition.
      about: {},
      functions: { [EDGES]: { function: 'numberOfEdges', about: 'node' } },
      rule: {
        type: 'function',
        options: { function: EDGES, operator: 'GREATER_THAN', value: 0 },
      },
      problem:
        'This wording has conditional text whose rules use a function that is about the node this stage is about, which this wording does not refer to.',
    },
  ])(
    'relies on a finish stage having no condition that reads $reads',
    async ({ about, functions, rule, problem }) => {
      const condition = '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c51';
      const result = await validateProtocol(
        {
          name: 'Protocol',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: { node: {}, edge: {}, ego: { variables: {} } },
          stages: [
            {
              id: FINISH_STAGE_ID,
              type: 'FinishSession',
              mode: 'confirmation',
              label: 'Finish',
              content: { en: '# Thank you' },
              finishedContent: {
                en: `{${conditionName(condition)}, select, true {You named someone.} other {Thanks.}}`,
              },
              finishLabel: { en: 'Finish' },
              finishConfirmation: { en: 'Finish this interview?' },
              finishFailed: { en: 'The interview could not be finished.' },
              outcome: 'completed',
              functions,
              conditions: {
                [condition]: {
                  ...about,
                  rules: [
                    { id: '7f3c1a52-0d4e-4b8a-9c21-5e6f7a8b9c52', ...rule },
                  ],
                },
              },
            },
          ],
        },
        { draft: true },
      );

      expect(result.success).toBe(false);
      expect(
        result.success ? [] : result.error.issues.map(({ message }) => message),
      ).toContain(problem);
    },
  );

  it('sends a researcher the whole finished interview to change while freezing is off', () => {
    const source = makeFinishedSource();
    const result = viewReady(source, {
      researcher: true,
      freezeCompletedInterviews: false,
    });

    expect(result.view).toBe('editable-finished');
    expect(result.payload.session.network).toStrictEqual(source.network);
    // The interview runs, so its resources are there.
    expect(result.payload.protocol.assets).toHaveLength(2);
    expect(result.assetUrls).toEqual({
      roster: 'https://files.example/ASSET_URL_SECRET.csv',
    });
    expect(result.payload.session.stageMetadata).toStrictEqual(
      source.stageMetadata,
    );
  });

  it.each([
    { researcher: false, freezeCompletedInterviews: true },
    { researcher: false, freezeCompletedInterviews: false },
    { researcher: true, freezeCompletedInterviews: true },
    { researcher: true, freezeCompletedInterviews: false },
  ])(
    'sends an unfinished interview whole when researcher=$researcher and freezing=$freezeCompletedInterviews',
    (viewer) => {
      const source = { ...makeFinishedSource(), finishTime: null };
      const result = viewReady(source, viewer);

      expect(result.view).toBe('active');
      expect(result.payload.session.network).toStrictEqual(source.network);
      expect(result.payload.session.stageMetadata).toStrictEqual(
        source.stageMetadata,
      );
    },
  );

  it.each([
    { researcher: false, freezeCompletedInterviews: true },
    { researcher: true, freezeCompletedInterviews: false },
  ])(
    'opens no view of a finished interview whose answers cannot be read when researcher=$researcher and freezing=$freezeCompletedInterviews',
    (viewer) => {
      const result = mapInterviewForViewer(
        { ...makeFinishedSource(), network: { nodes: 'unreadable' } },
        viewer,
      );

      expect(result).toMatchObject({ success: false, unreadable: 'session' });
      expect(result).not.toHaveProperty('payload');
    },
  );
});
