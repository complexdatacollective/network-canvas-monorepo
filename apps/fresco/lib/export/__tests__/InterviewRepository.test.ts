import { Effect } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@codaco/network-exporters/errors';
import { InterviewRepository } from '@codaco/network-exporters/services/InterviewRepository';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';
import {
  encryptedNetwork,
  schema8EncryptedNetwork,
} from '~/lib/__tests__/encryptedNetworks';

vi.mock('server-only', () => ({}));

const { mockGetInterviewsForExport } = vi.hoisted(() => ({
  mockGetInterviewsForExport: vi.fn(),
}));

vi.mock('~/queries/interviews', () => ({
  getInterviewsForExport: mockGetInterviewsForExport,
}));

import { PrismaInterviewRepository } from '~/lib/export/InterviewRepository';

const network = {
  nodes: [],
  edges: [],
  ego: {
    [entityPrimaryKeyProperty]: 'ego-uid',
    [entityAttributesProperty]: {},
  },
};

const row = (
  participant: { identifier: string; label: string | null },
  networkValue: unknown = network,
  finish: {
    finishTime: Date | null;
    finishOutcome: 'completed' | 'ineligible' | 'terminated' | null;
  } = { finishTime: null, finishOutcome: null },
  versionNumber: number | null = null,
) => ({
  id: 'interview-1',
  participant,
  startTime: new Date('2026-01-01'),
  ...finish,
  network: networkValue,
  protocol: { id: 'version-2', hash: 'protocol-hash', versionNumber },
});

const getForExport = (ids: string[]) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const repository = yield* InterviewRepository;
      return yield* repository.getForExport(ids);
    }).pipe(Effect.provide(PrismaInterviewRepository)),
  );

// The batch route reports and closes the stream only for a typed failure; a
// thrown parse error would be a defect that bypasses it and leaves the export
// hanging. This rejects unless the export failed in the error channel.
const getForExportFailure = (ids: string[]) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const repository = yield* InterviewRepository;
      return yield* repository.getForExport(ids);
    }).pipe(Effect.flip, Effect.provide(PrismaInterviewRepository)),
  );

describe('PrismaInterviewRepository', () => {
  it('exports the stable participant identifier, not the label', async () => {
    mockGetInterviewsForExport.mockResolvedValue([
      row({ identifier: 'P001', label: 'Alice' }),
    ]);

    const inputs = await getForExport(['interview-1']);

    expect(inputs[0]?.participantIdentifier).toBe('P001');
  });

  it('exports the identifier when the participant has no label', async () => {
    mockGetInterviewsForExport.mockResolvedValue([
      row({ identifier: 'P002', label: null }),
    ]);

    const inputs = await getForExport(['interview-1']);

    expect(inputs[0]?.participantIdentifier).toBe('P002');
  });

  it.each([
    ['the number of the version', 2, 2],
    ['1 for a row stored before versions existed', null, 1],
  ])(
    'refers to the row of the version, with %s',
    async (_case, stored, given) => {
      mockGetInterviewsForExport.mockResolvedValue([
        row({ identifier: 'P005', label: null }, network, undefined, stored),
      ]);

      const inputs = await getForExport(['interview-1']);

      expect(inputs[0]).toMatchObject({
        protocolKey: 'version-2',
        protocolVersion: given,
      });
    },
  );

  it('exports the outcome a finished interview recorded', async () => {
    mockGetInterviewsForExport.mockResolvedValue([
      row({ identifier: 'P005', label: null }, network, {
        finishTime: new Date('2026-01-02'),
        finishOutcome: 'ineligible',
      }),
    ]);

    const inputs = await getForExport(['interview-1']);

    expect(inputs[0]?.finishOutcome).toBe('ineligible');
  });

  it.each([
    ['an unfinished interview', null],
    [
      'an interview finished before outcomes were recorded',
      new Date('2026-01-02'),
    ],
  ])('exports a null outcome for %s', async (_case, finishTime) => {
    mockGetInterviewsForExport.mockResolvedValue([
      row({ identifier: 'P006', label: null }, network, {
        finishTime,
        finishOutcome: null,
      }),
    ]);

    const inputs = await getForExport(['interview-1']);

    expect(inputs[0]?.finishOutcome).toBeNull();
  });

  it('normalizes legacy null attributes before export', async () => {
    mockGetInterviewsForExport.mockResolvedValue([
      row(
        { identifier: 'P003', label: null },
        {
          ...network,
          ego: {
            ...network.ego,
            attributes: { unanswered: null, answered: false },
          },
        },
      ),
    ]);

    const inputs = await getForExport(['interview-1']);

    expect(inputs[0]?.network.ego.attributes).toEqual({ answered: false });
  });

  it('fails the export with a typed error when a stored network does not parse', async () => {
    mockGetInterviewsForExport.mockResolvedValue([
      row(
        { identifier: 'P004', label: null },
        {
          ...network,
          ego: {
            ...network.ego,
            attributes: { invalid: { nested: 'value' } },
          },
        },
      ),
    ]);

    const error = await getForExportFailure(['interview-1']);

    expect(error).toBeInstanceOf(DatabaseError);
  });

  it('fails the export rather than exporting an empty network for a missing one', async () => {
    mockGetInterviewsForExport.mockResolvedValue([
      row({ identifier: 'P005', label: null }, null),
    ]);

    const error = await getForExportFailure(['interview-1']);

    expect(error).toBeInstanceOf(DatabaseError);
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
  ])('exports a network with $label unchanged', async ({ stored }) => {
    mockGetInterviewsForExport.mockResolvedValue([
      row({ identifier: 'P005', label: null }, stored),
    ]);

    const inputs = await getForExport(['interview-1']);

    expect(inputs[0]?.network).toStrictEqual(stored);
  });
});
