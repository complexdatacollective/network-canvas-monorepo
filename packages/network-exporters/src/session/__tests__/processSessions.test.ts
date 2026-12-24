import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';

import { dynamicValueNameFor } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entitySecureAttributesMeta,
} from '@codaco/shared-consts';

import { currentProtocolLanguages } from '../../__tests__/protocolLanguagesFixture';
import {
  testObjectId,
  testTypeId,
  testVariableId,
} from '../../__tests__/testIds';
import { DatabaseError } from '../../errors';
import type { InterviewExportInput, ProtocolExportInput } from '../../input';
import type { ExportOptions } from '../../options';
import { ProtocolRepository } from '../../services/ProtocolRepository';
import { processSessions } from '../processSessions';

const mkSession = (
  id: string,
  hash: string,
  ego = 'ego-1',
): InterviewExportInput => ({
  id,
  participantIdentifier: `p-${id}`,
  startTime: new Date('2025-01-01'),
  finishTime: new Date('2025-01-01'),
  network: {
    nodes: [],
    edges: [],
    ego: { _uid: ego, [entityAttributesProperty]: {} },
  },
  protocolHash: hash,
  finishOutcome: 'completed',
});

const protocol = (hash: string): ProtocolExportInput => ({
  hash,
  name: `Protocol ${hash}`,
  codebook: { node: {}, edge: {} },
  layoutNodeTypes: {},
  ...currentProtocolLanguages,
});

const mkRepo = (mapping: Record<string, ProtocolExportInput>) =>
  Layer.succeed(ProtocolRepository, {
    getProtocols: () => Effect.succeed(mapping),
  });

const opts: ExportOptions = {
  exportGraphML: true,
  exportCSV: false,
  globalOptions: {
    useScreenLayoutCoordinates: false,
    screenLayoutHeight: 0,
    screenLayoutWidth: 0,
  },
};

describe('processSessions', () => {
  it('returns grouped, resequenced sessions and an empty failure list when all protocols resolve', async () => {
    const sessions = [mkSession('s1', 'hA'), mkSession('s2', 'hA')];
    const repo = mkRepo({ hA: protocol('hA') });

    const { grouped, protocols, failures } = await Effect.runPromise(
      processSessions(sessions, opts).pipe(Effect.provide(repo)),
    );

    expect(failures).toEqual([]);
    expect(protocols.hA?.hash).toBe('hA');
    expect(Object.keys(grouped)).toEqual(['hA']);
    expect(grouped.hA).toHaveLength(2);
  });

  it('adds the values of dynamic attributes before the network is numbered and divided', async () => {
    const TODAY = testObjectId('today');
    const DAY = testObjectId('day');
    const repo = mkRepo({
      hA: {
        ...protocol('hA'),
        codebook: {
          interview: {
            dynamicAttributes: {
              [DAY]: {
                name: 'day',
                type: 'datetime',
                value: {
                  value: dynamicValueNameFor({ kind: 'function', id: TODAY }),
                },
              },
            },
            functions: { [TODAY]: { function: 'today' } },
          },
        },
      },
    });

    const { grouped } = await Effect.runPromise(
      processSessions([mkSession('s1', 'hA')], opts).pipe(Effect.provide(repo)),
    );

    expect(grouped.hA?.[0]?.ego[entityAttributesProperty]).toEqual({
      [DAY]: '2025-01-01',
    });
  });

  it('routes sessions whose protocols are missing into failures with kind=protocol-missing', async () => {
    const sessions = [mkSession('s1', 'hA'), mkSession('s2', 'hMISSING')];
    const repo = mkRepo({ hA: protocol('hA') });

    const { grouped, failures } = await Effect.runPromise(
      processSessions(sessions, opts).pipe(Effect.provide(repo)),
    );

    expect(grouped.hA).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0]?.kind).toBe('protocol-missing');
    expect(failures[0]?.sessionId).toBe('s2');
  });

  it('removes legacy null attributes before grouping formatted sessions', async () => {
    const session = mkSession('s1', 'hA');
    // The attribute type models the post-cleanup shape, so the legacy null this
    // test feeds in has to go round it.
    Reflect.set(
      session.network.ego[entityAttributesProperty],
      'unanswered',
      null,
    );
    const repo = mkRepo({ hA: protocol('hA') });

    const { grouped, failures } = await Effect.runPromise(
      processSessions([session], opts).pipe(Effect.provide(repo)),
    );

    expect(failures).toEqual([]);
    expect(grouped.hA?.[0]?.ego[entityAttributesProperty]).not.toHaveProperty(
      'unanswered',
    );
  });

  it('isolates invalid defined attribute values as per-session failures', async () => {
    const validSession = mkSession('valid', 'hA');
    const invalidSession = mkSession('invalid', 'hA');
    Reflect.set(
      invalidSession.network.ego[entityAttributesProperty],
      'invalid-value',
      { unsupported: true },
    );
    const repo = mkRepo({ hA: protocol('hA') });

    const { grouped, failures } = await Effect.runPromise(
      processSessions([validSession, invalidSession], opts).pipe(
        Effect.provide(repo),
      ),
    );

    expect(grouped.hA).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0]?.kind).toBe('session-processing');
    expect(failures[0]?.sessionId).toBe('invalid');
  });

  it('propagates DatabaseError fatally', async () => {
    const sessions = [mkSession('s1', 'hA')];
    const failingRepo = Layer.succeed(ProtocolRepository, {
      getProtocols: () =>
        Effect.fail(new DatabaseError({ cause: new Error('db down') })),
    });

    await expect(
      Effect.runPromise(
        processSessions(sessions, opts).pipe(Effect.provide(failingRepo)),
      ),
    ).rejects.toThrow();
  });

  it.each([
    {
      label: 'metadata without a salt',
      metadata: { iv: [15, 243, 77] },
    },
    {
      label: 'schema 8 metadata with a salt',
      metadata: { iv: [15, 243, 77], salt: [44, 130, 213] },
    },
  ])(
    'processes a network with encrypted values: $label',
    async ({ metadata }) => {
      const session = mkSession('s1', 'hA');
      session.network = {
        nodes: [
          {
            _uid: 'node-1',
            type: testTypeId('person'),
            [entityAttributesProperty]: {
              [testVariableId('p-name')]: [201, 17, 93, 4],
            },
            [entitySecureAttributesMeta]: {
              [testVariableId('p-name')]: metadata,
            },
          },
        ],
        edges: [],
        ego: session.network.ego,
      };
      const repo = mkRepo({ hA: protocol('hA') });

      const { grouped, failures } = await Effect.runPromise(
        processSessions([session], opts).pipe(Effect.provide(repo)),
      );

      expect(failures).toEqual([]);
      expect(grouped.hA?.[0]?.nodes[0]?.[entityAttributesProperty]).toEqual({
        [testVariableId('p-name')]: [201, 17, 93, 4],
      });
      expect(grouped.hA?.[0]?.nodes[0]?.[entitySecureAttributesMeta]).toEqual({
        [testVariableId('p-name')]: metadata,
      });
    },
  );
});
