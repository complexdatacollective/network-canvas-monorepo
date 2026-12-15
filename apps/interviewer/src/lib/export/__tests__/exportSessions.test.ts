import { afterEach, describe, expect, it, vi } from 'vitest';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';

import { runExport } from '../exportSessions';
import type { ExportWorkerMessage, ExportWorkerStart } from '../exportWorker';

const getSessionsForExport = vi.fn();
const getProtocolsByHashes = vi.fn();
const runPipelineWithData = vi.fn();

vi.mock('~/lib/db/api', () => ({
  getSessionsForExport: (...args: unknown[]) => getSessionsForExport(...args),
  getProtocolsByHashes: (...args: unknown[]) => getProtocolsByHashes(...args),
}));

vi.mock('../exportPipelineRunner', () => ({
  runPipelineWithData: (...args: unknown[]) => runPipelineWithData(...args),
}));

// A schema 9 protocol row, as far as the export reads it.
const currentProtocolRow = (protocol: Record<string, unknown> = {}) => ({
  hash: 'hash-1',
  name: 'Protocol',
  schemaVersion: 9,
  codebook: {},
  protocol: {
    stages: [],
    localization: { defaultLocale: 'en', locales: ['en'] },
    ...protocol,
  },
});

function seedDb() {
  getSessionsForExport.mockResolvedValue([
    {
      id: 's1',
      caseId: 'case-1',
      startedAt: 1722772800000,
      finishedAt: 1722776400000,
      network: { nodes: [], edges: [], ego: {} },
      protocolHash: 'hash-1',
      finishStageId: 'finish-ineligible',
      finishOutcome: 'ineligible',
    },
  ]);
  getProtocolsByHashes.mockResolvedValue([currentProtocolRow()]);
}

const exportOptions = {
  exportGraphML: true,
  exportCSV: false,
  globalOptions: {
    useScreenLayoutCoordinates: false,
    screenLayoutHeight: 0,
    screenLayoutWidth: 0,
  },
  appVersion: 'test',
  commitHash: 'interviewer',
};

// Stands in for the export worker: captures the start message and lets tests
// drive the reply protocol.
class FakeWorker extends EventTarget {
  static instances: FakeWorker[] = [];
  posted: ExportWorkerStart[] = [];
  terminated = false;

  constructor() {
    super();
    FakeWorker.instances.push(this);
  }

  postMessage(message: ExportWorkerStart) {
    this.posted.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  reply(message: ExportWorkerMessage) {
    this.dispatchEvent(new MessageEvent('message', { data: message }));
  }
}

describe('runExport via the export worker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    FakeWorker.instances = [];
  });

  it('fetches inputs on the main thread, posts them, and resolves on done', async () => {
    seedDb();
    vi.stubGlobal('Worker', FakeWorker);
    const onEvent = vi.fn();

    const exportPromise = runExport({
      options: exportOptions,
      sessionIds: ['s1'],
      onEvent,
    });
    await vi.waitFor(() => {
      expect(FakeWorker.instances).toHaveLength(1);
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1);
    });
    const worker = FakeWorker.instances[0];
    if (!worker) throw new Error('worker not constructed');

    const start = worker.posted[0];
    if (!start) throw new Error('start message not posted');
    expect(start.type).toBe('start');
    expect(start.data.sessions.map((s) => s.id)).toEqual(['s1']);
    expect(start.data.sessions.map((s) => s.finishOutcome)).toEqual([
      'ineligible',
    ]);
    expect(Object.keys(start.data.protocols)).toEqual(['hash-1']);

    worker.reply({
      type: 'event',
      event: { type: 'stage', stage: 'generating', message: 'Generating…' },
    });
    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'stage', stage: 'generating' }),
    );

    const blob = new Blob(['zip']);
    worker.reply({
      type: 'done',
      result: {
        status: 'success',
        successfulExports: [],
        failedExports: [],
        warnings: [],
        output: {},
      },
      blob,
      fileName: 'export.zip',
    });

    const run = await exportPromise;
    expect(run.blob).toBe(blob);
    expect(run.fileName).toBe('export.zip');
    expect(worker.terminated).toBe(true);
    expect(runPipelineWithData).not.toHaveBeenCalled();
  });

  it('exports a schema 8 interview with its protocol’s codebook as collected', async () => {
    const schema8Codebook = {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: { nickname: { name: 'nickname', type: 'text' } },
        },
      },
    };
    getSessionsForExport.mockResolvedValue([
      {
        id: 's8',
        caseId: 'case-8',
        startedAt: 1722772800000,
        finishedAt: 1722776400000,
        network: { nodes: [], edges: [], ego: {} },
        protocolHash: 'hash-8',
      },
    ]);
    getProtocolsByHashes.mockResolvedValue([
      {
        hash: 'hash-8',
        name: 'Schema 8 Protocol',
        schemaVersion: 8,
        codebook: schema8Codebook,
      },
    ]);
    vi.stubGlobal('Worker', FakeWorker);

    const exportPromise = runExport({
      options: exportOptions,
      sessionIds: ['s8'],
      onEvent: vi.fn(),
    });
    await vi.waitFor(() => {
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1);
    });
    const worker = FakeWorker.instances[0];
    const start = worker?.posted[0];
    if (!worker || !start) throw new Error('start message not posted');

    expect(start.data.sessions).toEqual([
      expect.objectContaining({ id: 's8', finishOutcome: null }),
    ]);
    // Labelled from its codebook alone, as before schema 9.
    expect(start.data.protocols['hash-8']).toEqual({
      hash: 'hash-8',
      name: 'Schema 8 Protocol',
      codebook: schema8Codebook,
      schemaVersion: 8,
      layoutNodeTypes: {},
    });

    worker.reply({ type: 'error', message: 'stop', stack: 'Error: stop' });
    await expect(exportPromise).rejects.toThrow('stop');
  });

  it("hands the worker a schema 9 protocol's languages and wording, which labels its nodes", async () => {
    seedDb();
    const localization = { defaultLocale: 'fr', locales: ['en', 'fr'] };
    const interfaceText = {
      messages: {
        defaultNodeLabel: {
          fr: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Personne {number}}}}}',
        },
      },
    };
    getProtocolsByHashes.mockResolvedValue([
      currentProtocolRow({ localization, interfaceText }),
    ]);
    vi.stubGlobal('Worker', FakeWorker);

    void runExport({ options: exportOptions, sessionIds: ['s1'] }).catch(
      () => {},
    );
    await vi.waitFor(() => {
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1);
    });

    const start = FakeWorker.instances[0]?.posted[0];
    expect(start?.data.protocols['hash-1']).toEqual({
      hash: 'hash-1',
      name: 'Protocol',
      codebook: {},
      layoutNodeTypes: {},
      localization,
      interfaceText,
      suppliedWording: SUPPLIED_WORDING,
    });
    // What is posted to a worker must survive structured cloning.
    expect(structuredClone(start?.data)).toEqual(start?.data);
  });

  it('schema 8 export through Interviewer hands node layouts over as layouts and drops ego and edge ones', async () => {
    const position = {
      name: 'position',
      type: 'layout',
    };
    const nickname = { name: 'nickname', type: 'text' };
    getSessionsForExport.mockResolvedValue([
      {
        id: 's8',
        caseId: 'case-8',
        startedAt: 1722772800000,
        finishedAt: 1722776400000,
        network: { nodes: [], edges: [], ego: {} },
        protocolHash: 'hash-8',
      },
    ]);
    getProtocolsByHashes.mockResolvedValue([
      {
        hash: 'hash-8',
        name: 'Schema 8 Protocol',
        schemaVersion: 8,
        codebook: {
          ego: {
            variables: {
              egoSpot: { name: 'egoSpot', type: 'layout' },
              nickname,
            },
          },
          edge: {
            knows: {
              name: 'Knows',
              variables: {
                edgeSpot: { name: 'edgeSpot', type: 'layout' },
                nickname,
              },
            },
            likes: { name: 'Likes' },
          },
          node: {
            person: { name: 'Person', variables: { nickname, position } },
            place: { name: 'Place', variables: { position } },
            pet: { name: 'Pet' },
          },
        },
      },
    ]);
    vi.stubGlobal('Worker', FakeWorker);

    void runExport({
      options: exportOptions,
      sessionIds: ['s8'],
    }).catch(() => {});
    await vi.waitFor(() => {
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1);
    });

    // The exporter has no layout variable type: each schema 8 node layout
    // variable is handed over as a layout of the node types that declared it,
    // and an ego or edge one, which no stage could place, is dropped.
    expect(
      FakeWorker.instances[0]?.posted[0]?.data.protocols['hash-8'],
    ).toEqual({
      hash: 'hash-8',
      name: 'Schema 8 Protocol',
      schemaVersion: 8,
      codebook: {
        ego: { variables: { nickname } },
        edge: {
          knows: { name: 'Knows', variables: { nickname } },
          likes: { name: 'Likes' },
        },
        node: {
          person: { name: 'Person', variables: { nickname } },
          place: { name: 'Place', variables: {} },
          pet: { name: 'Pet' },
        },
        layouts: { position: { name: 'position' } },
      },
      layoutNodeTypes: { position: ['person', 'place'] },
    });
  });

  it('schema 8 export through Interviewer hands every edge type over as undirected with no endpoint rules', async () => {
    getSessionsForExport.mockResolvedValue([
      {
        id: 's8',
        caseId: 'case-8',
        startedAt: 1722772800000,
        finishedAt: 1722776400000,
        network: { nodes: [], edges: [], ego: {} },
        protocolHash: 'hash-8',
      },
    ]);
    // Schema 8 edge types accepted any key, so a hand-edited file can carry
    // the two that make a schema 9 edge type directed or limit its endpoints.
    getProtocolsByHashes.mockResolvedValue([
      {
        hash: 'hash-8',
        name: 'Schema 8 Protocol',
        schemaVersion: 8,
        codebook: {
          edge: {
            follows: {
              name: 'Follows',
              color: 'edge-color-seq-1',
              directed: true,
              endpointRules: [{ sourceType: 'person', targetType: 'person' }],
            },
            likes: { name: 'Likes' },
          },
          node: { person: { name: 'Person' } },
        },
      },
    ]);
    vi.stubGlobal('Worker', FakeWorker);

    void runExport({
      options: exportOptions,
      sessionIds: ['s8'],
    }).catch(() => {});
    await vi.waitFor(() => {
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1);
    });

    expect(
      FakeWorker.instances[0]?.posted[0]?.data.protocols['hash-8'],
    ).toEqual({
      hash: 'hash-8',
      name: 'Schema 8 Protocol',
      schemaVersion: 8,
      codebook: {
        edge: {
          follows: { name: 'Follows', color: 'edge-color-seq-1' },
          likes: { name: 'Likes' },
        },
        node: { person: { name: 'Person' } },
      },
      layoutNodeTypes: {},
    });
  });

  it('schema 9 export through Interviewer gives each layout the node types its stages place in it', async () => {
    getSessionsForExport.mockResolvedValue([
      {
        id: 's9',
        caseId: 'case-9',
        startedAt: 1722772800000,
        finishedAt: 1722776400000,
        network: { nodes: [], edges: [], ego: {} },
        protocolHash: 'hash-9',
      },
    ]);
    const codebook = {
      node: { person: { name: 'Person' }, place: { name: 'Place' } },
      layouts: { map: { name: 'map' }, spare: { name: 'spare' } },
    };
    getProtocolsByHashes.mockResolvedValue([
      {
        hash: 'hash-9',
        name: 'Schema 9 Protocol',
        schemaVersion: 9,
        codebook,
        protocol: {
          localization: { defaultLocale: 'en', locales: ['en'] },
          stages: [
            {
              id: 'sociogram',
              type: 'Sociogram',
              label: 'Sociogram',
              subject: { entity: 'node', types: ['person'] },
              layout: 'map',
              prompts: [{ id: 'place', text: 'Place people' }],
            },
            {
              id: 'narrative',
              type: 'Narrative',
              label: 'Narrative',
              subject: { entity: 'node', types: ['place'] },
              presets: [{ id: 'preset', label: 'Preset', layout: 'spare' }],
            },
          ],
        },
      },
    ]);
    vi.stubGlobal('Worker', FakeWorker);

    void runExport({
      options: exportOptions,
      sessionIds: ['s9'],
    }).catch(() => {});
    await vi.waitFor(() => {
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1);
    });

    // A Narrative preset only reads its layout, so it gives Place no
    // position there.
    expect(
      FakeWorker.instances[0]?.posted[0]?.data.protocols['hash-9'],
    ).toEqual({
      hash: 'hash-9',
      name: 'Schema 9 Protocol',
      codebook,
      layoutNodeTypes: { map: ['person'], spare: [] },
      localization: { defaultLocale: 'en', locales: ['en'] },
      suppliedWording: SUPPLIED_WORDING,
    });
  });

  it("exports each session's finish outcome, and none it did not record", async () => {
    const network = { nodes: [], edges: [], ego: {} };
    getSessionsForExport.mockResolvedValue([
      {
        id: 'recorded',
        caseId: 'case-1',
        startedAt: 1722772800000,
        finishedAt: 1722776400000,
        network,
        protocolHash: 'hash-1',
        finishStageId: 'finish-terminated',
        finishOutcome: 'terminated',
      },
      {
        // Finished before outcomes were recorded: not backfilled.
        id: 'unrecorded',
        caseId: 'case-2',
        startedAt: 1722772800000,
        finishedAt: 1722776400000,
        network,
        protocolHash: 'hash-1',
      },
      {
        id: 'unfinished',
        caseId: 'case-3',
        startedAt: 1722772800000,
        finishedAt: null,
        network,
        protocolHash: 'hash-1',
      },
    ]);
    getProtocolsByHashes.mockResolvedValue([currentProtocolRow()]);
    vi.stubGlobal('Worker', FakeWorker);

    void runExport({
      options: exportOptions,
      sessionIds: ['recorded', 'unrecorded', 'unfinished'],
    }).catch(() => {});
    await vi.waitFor(() => {
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1);
    });

    const start = FakeWorker.instances[0]?.posted[0];
    expect(
      start?.data.sessions.map(({ id, finishOutcome }) => [id, finishOutcome]),
    ).toEqual([
      ['recorded', 'terminated'],
      ['unrecorded', null],
      ['unfinished', null],
    ]);
  });

  it('rejects with the worker-reported error, preserving the stack', async () => {
    seedDb();
    vi.stubGlobal('Worker', FakeWorker);

    const exportPromise = runExport({
      options: exportOptions,
      sessionIds: ['s1'],
    });
    await vi.waitFor(() =>
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1),
    );

    FakeWorker.instances[0]?.reply({
      type: 'error',
      message: 'zip failed',
      stack: 'Error: zip failed\n    at exportWorker',
    });

    await expect(exportPromise).rejects.toMatchObject({
      message: 'zip failed',
      stack: expect.stringContaining('at exportWorker'),
    });
    expect(FakeWorker.instances[0]?.terminated).toBe(true);
  });

  it('aborting terminates the worker and rejects as a cancellation', async () => {
    seedDb();
    vi.stubGlobal('Worker', FakeWorker);
    const controller = new AbortController();

    const exportPromise = runExport({
      options: exportOptions,
      sessionIds: ['s1'],
      signal: controller.signal,
    });
    await vi.waitFor(() =>
      expect(FakeWorker.instances[0]?.posted).toHaveLength(1),
    );

    controller.abort();

    await expect(exportPromise).rejects.toThrow('Export was cancelled');
    expect(FakeWorker.instances[0]?.terminated).toBe(true);
  });

  it('an already-aborted signal starts no database reads', async () => {
    seedDb();
    vi.stubGlobal('Worker', FakeWorker);
    const controller = new AbortController();
    controller.abort();

    await expect(
      runExport({
        options: exportOptions,
        sessionIds: ['s1'],
        signal: controller.signal,
      }),
    ).rejects.toThrow('Export was cancelled');

    expect(getSessionsForExport).not.toHaveBeenCalled();
    expect(getProtocolsByHashes).not.toHaveBeenCalled();
    expect(FakeWorker.instances).toHaveLength(0);
  });

  it('aborting during the session read stops before the protocol read', async () => {
    const controller = new AbortController();
    // Cancel lands while the session read is in flight.
    getSessionsForExport.mockImplementation(() => {
      controller.abort();
      return Promise.resolve([
        {
          id: 's1',
          caseId: 'case-1',
          startedAt: 1722772800000,
          finishedAt: null,
          network: { nodes: [], edges: [], ego: {} },
          protocolHash: 'hash-1',
        },
      ]);
    });
    vi.stubGlobal('Worker', FakeWorker);

    await expect(
      runExport({
        options: exportOptions,
        sessionIds: ['s1'],
        signal: controller.signal,
      }),
    ).rejects.toThrow('Export was cancelled');

    expect(getProtocolsByHashes).not.toHaveBeenCalled();
    expect(FakeWorker.instances).toHaveLength(0);
  });

  it('runs the pipeline on the main thread when Worker is unavailable', async () => {
    seedDb();
    vi.stubGlobal('Worker', undefined);
    runPipelineWithData.mockResolvedValue({
      result: {
        status: 'success',
        successfulExports: [],
        failedExports: [],
        warnings: [],
        output: {},
      },
      blob: new Blob(['zip']),
      fileName: 'export.zip',
    });

    const run = await runExport({
      options: exportOptions,
      sessionIds: ['s1'],
    });

    expect(runPipelineWithData).toHaveBeenCalledOnce();
    expect(run.fileName).toBe('export.zip');
  });
});
