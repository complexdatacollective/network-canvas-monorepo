import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SyntheticDataConstraintError } from '@codaco/protocol-utilities';
import type * as ProtocolUtilities from '@codaco/protocol-utilities';

import type { StoredProtocol } from '../../db/types';

const {
  mockGenerateNetwork,
  mockGetProtocolByHash,
  mockCreateSession,
  mockUpdateSession,
  mockDeleteSessions,
} = vi.hoisted(() => ({
  mockGenerateNetwork: vi.fn(),
  mockGetProtocolByHash: vi.fn(),
  mockCreateSession: vi.fn(),
  mockUpdateSession: vi.fn(),
  mockDeleteSessions: vi.fn(),
}));

vi.mock('@codaco/protocol-utilities', async () => {
  const actual = await vi.importActual<typeof ProtocolUtilities>(
    '@codaco/protocol-utilities',
  );
  return { ...actual, generateNetwork: mockGenerateNetwork };
});

vi.mock('../../db/api', () => ({
  getProtocolByHash: mockGetProtocolByHash,
  createSession: mockCreateSession,
  updateSession: mockUpdateSession,
  deleteSessions: mockDeleteSessions,
}));

vi.mock('@codaco/interview', () => ({
  getInterviewProgress: () => ({ progress: 100 }),
}));

vi.mock('../loadRosterData', () => ({
  loadRosterNodesForStages: async () => ({}),
}));

const { generateSyntheticSessions } = await import('../generate');

const HASH = 'protocol-hash';

// Stands in for IndexedDB: `createSession` inserts, `deleteSessions` removes,
// so a test can assert on exactly what a batch left behind.
const store = new Map<string, { id: string }>();

function emptyNetwork() {
  return { nodes: [], edges: [], ego: undefined };
}

function generationResult() {
  return {
    network: emptyNetwork(),
    stageMetadata: undefined,
    currentStep: 0,
    droppedOut: false,
  };
}

/** A refusal decided before drawing, as `analyseFeasibility` makes one. */
function refusal() {
  return new SyntheticDataConstraintError([
    {
      entity: 'node',
      entityType: 'person',
      entityTypeName: 'Person',
      variableIds: ['band-var'],
      variableNames: ['Band'],
      rules: ['unique'],
      reasonCode: 'insufficientUniqueValues',
      reason:
        'only 2 distinct values are possible, but up to 5 nodes of this type can be generated',
    },
  ]);
}

const storageFailure = () => new Error('the session could not be saved');

beforeEach(() => {
  vi.clearAllMocks();
  store.clear();

  mockGetProtocolByHash.mockResolvedValue({
    hash: HASH,
    name: 'Test Protocol',
    schemaVersion: 9,
    codebook: {},
    protocol: {
      schemaVersion: 9,
      stages: [],
      localization: { defaultLocale: 'en', locales: ['en', 'es'] },
    },
  } as unknown as StoredProtocol);

  let next = 0;
  mockCreateSession.mockImplementation(async () => {
    const session = { id: `session-${++next}` };
    store.set(session.id, session);
    return session;
  });
  mockUpdateSession.mockResolvedValue(undefined);
  mockDeleteSessions.mockImplementation(async (ids: readonly string[]) => {
    for (const id of ids) store.delete(id);
  });
});

describe('generateSyntheticSessions', () => {
  it('writes nothing for a schema 8 protocol, whose interviews Interviewer 8 writes', async () => {
    mockGetProtocolByHash.mockResolvedValue({
      hash: HASH,
      name: 'Schema 8 Protocol',
      schemaVersion: 8,
      codebook: {},
      protocol: { schemaVersion: 8, stages: [] },
    } as unknown as StoredProtocol);
    mockGenerateNetwork.mockImplementation(generationResult);

    await expect(
      generateSyntheticSessions({
        protocolHash: HASH,
        count: 2,
        simulateDropOut: false,
        respectSkipLogicAndFiltering: false,
      }),
    ).rejects.toThrow('is not at schema 9');
    expect(mockCreateSession).not.toHaveBeenCalled();
  });

  it('answers the forms in the language that an interview started on this device shows', async () => {
    mockGenerateNetwork.mockImplementation(generationResult);
    const languages = vi
      .spyOn(navigator, 'languages', 'get')
      .mockReturnValue(['es-MX', 'en']);
    try {
      await generateSyntheticSessions({
        protocolHash: HASH,
        count: 2,
        simulateDropOut: false,
        respectSkipLogicAndFiltering: false,
      });
    } finally {
      languages.mockRestore();
    }

    expect(mockGenerateNetwork).toHaveBeenCalledTimes(2);
    for (const [params] of mockGenerateNetwork.mock.calls) {
      // The protocol's languages go too, so that a form without a document
      // in that language falls back to the default as the interview does.
      expect(params).toMatchObject({
        formLanguage: 'es',
        localization: { defaultLocale: 'en', locales: ['en', 'es'] },
      });
    }
  });

  it('persists the whole batch when every draw succeeds', async () => {
    mockGenerateNetwork.mockImplementation(generationResult);

    const created = await generateSyntheticSessions({
      protocolHash: HASH,
      count: 5,
      simulateDropOut: false,
      respectSkipLogicAndFiltering: false,
    });

    expect(created).toBe(5);
    expect(store.size).toBe(5);
    expect(mockDeleteSessions).not.toHaveBeenCalled();
  });

  it('leaves nothing stored when storage fails part-way through', async () => {
    mockGenerateNetwork.mockImplementation(generationResult);
    const create = mockCreateSession.getMockImplementation();
    let writes = 0;
    mockCreateSession.mockImplementation(async () => {
      writes += 1;
      if (writes > 3 || create === undefined) throw storageFailure();
      return create();
    });

    await expect(
      generateSyntheticSessions({
        protocolHash: HASH,
        count: 10,
        simulateDropOut: false,
        respectSkipLogicAndFiltering: false,
      }),
    ).rejects.toThrow('the session could not be saved');

    // Three sessions were written before the failure; none survive it.
    expect(mockCreateSession).toHaveBeenCalledTimes(4);
    expect(mockDeleteSessions).toHaveBeenCalledWith([
      'session-1',
      'session-2',
      'session-3',
    ]);
    expect(store.size).toBe(0);
  });

  it('rolls back sessions written before the drop-out top-up fails', async () => {
    // Every session drops out, so the 10%-completed top-up runs and writes to
    // rows that already exist. Its first write fails.
    mockGenerateNetwork.mockImplementation(() => ({
      ...generationResult(),
      droppedOut: true,
    }));
    let updates = 0;
    mockUpdateSession.mockImplementation(async () => {
      updates += 1;
      if (updates > 4) throw storageFailure();
    });

    await expect(
      generateSyntheticSessions({
        protocolHash: HASH,
        count: 4,
        simulateDropOut: true,
        respectSkipLogicAndFiltering: false,
      }),
    ).rejects.toThrow('the session could not be saved');

    expect(mockCreateSession).toHaveBeenCalledTimes(4);
    expect(store.size).toBe(0);
  });

  it('reports the generation failure even when the rollback itself fails', async () => {
    mockGenerateNetwork.mockImplementation(generationResult);
    mockUpdateSession
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(storageFailure());
    mockDeleteSessions.mockRejectedValue(new Error('database is closed'));

    await expect(
      generateSyntheticSessions({
        protocolHash: HASH,
        count: 5,
        simulateDropOut: false,
        respectSkipLogicAndFiltering: false,
      }),
    ).rejects.toThrow('the session could not be saved');
  });

  it('rolls back the row whose own update failed, not just its predecessors', async () => {
    // `createSession` inserts the row; `updateSession` fills it in. A failure
    // between the two — a rejected encryption or IndexedDB write — leaves a
    // committed row that the batch never finished. It has to roll back too.
    mockGenerateNetwork.mockImplementation(generationResult);
    mockUpdateSession.mockRejectedValueOnce(new Error('database write failed'));

    await expect(
      generateSyntheticSessions({
        protocolHash: HASH,
        count: 5,
        simulateDropOut: false,
        respectSkipLogicAndFiltering: false,
      }),
    ).rejects.toThrow('database write failed');

    expect(mockCreateSession).toHaveBeenCalledTimes(1);
    expect(mockDeleteSessions).toHaveBeenCalledWith(['session-1']);
    expect(store.size).toBe(0);
  });

  it('rolls back every earlier row when a later update fails', async () => {
    mockGenerateNetwork.mockImplementation(generationResult);
    mockUpdateSession
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('database write failed'));

    await expect(
      generateSyntheticSessions({
        protocolHash: HASH,
        count: 5,
        simulateDropOut: false,
        respectSkipLogicAndFiltering: false,
      }),
    ).rejects.toThrow('database write failed');

    expect(mockDeleteSessions).toHaveBeenCalledWith([
      'session-1',
      'session-2',
      'session-3',
    ]);
    expect(store.size).toBe(0);
  });

  it('rolls back an empty batch, naming no session, when generation is refused', async () => {
    // `generateNetwork` refuses before it draws, so a refusal comes from the
    // first call, before any session exists.
    mockGenerateNetwork.mockImplementation(() => {
      throw refusal();
    });

    await expect(
      generateSyntheticSessions({
        protocolHash: HASH,
        count: 3,
        simulateDropOut: false,
        respectSkipLogicAndFiltering: false,
      }),
    ).rejects.toThrow(SyntheticDataConstraintError);

    expect(mockCreateSession).not.toHaveBeenCalled();
    expect(mockDeleteSessions).toHaveBeenCalledWith([]);
  });
});
