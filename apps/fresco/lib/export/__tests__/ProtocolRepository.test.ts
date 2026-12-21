import { Effect } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import { SUPPLIED_WORDING } from '@codaco/interview/supplied-wording';
import { DatabaseError } from '@codaco/network-exporters/errors';
import { ProtocolRepository } from '@codaco/network-exporters/services/ProtocolRepository';

const { mockFindMany } = vi.hoisted(() => ({ mockFindMany: vi.fn() }));

vi.mock('~/lib/db', () => ({
  prisma: { protocol: { findMany: mockFindMany } },
}));

import { PrismaProtocolRepository } from '~/lib/export/ProtocolRepository';

const row = (
  codebook: unknown,
  extra: Partial<{
    stages: unknown[];
    localization: unknown;
    interfaceText: unknown;
  }> = {},
) => ({
  hash: 'protocol-hash',
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  interfaceText: null,
  codebook,
  stages: [],
  experiments: null,
  ...extra,
});

const emptyCodebook = { node: {}, edge: {}, ego: { variables: {} } };

const getProtocols = Effect.gen(function* () {
  const repository = yield* ProtocolRepository;
  return yield* repository.getProtocols(['protocol-hash']);
}).pipe(Effect.provide(PrismaProtocolRepository));

describe('PrismaProtocolRepository', () => {
  it('exports the codebook it reads', async () => {
    mockFindMany.mockResolvedValue([row(emptyCodebook)]);

    const protocols = await Effect.runPromise(getProtocols);

    expect(protocols['protocol-hash']?.codebook).toEqual(emptyCodebook);
  });

  // GraphML labels each node with its Label in the protocol's default
  // language, as the protocol words it.
  it("hands over a schema 9 protocol's languages, its own wording and Network Canvas's wording", async () => {
    const localization = { defaultLocale: 'fr', locales: ['en', 'fr'] };
    const interfaceText = {
      messages: {
        defaultNodeLabel: {
          fr: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Personne {number}}}}}',
        },
      },
    };
    mockFindMany.mockResolvedValue([
      row(emptyCodebook, { localization, interfaceText }),
    ]);

    const protocols = await Effect.runPromise(getProtocols);

    expect(protocols['protocol-hash']).toMatchObject({
      localization,
      interfaceText,
      suppliedWording: SUPPLIED_WORDING,
    });
  });

  it('gives each layout the node types its stages place in it', async () => {
    const person = '00000000-0000-4000-8000-000000000001';
    const closeness = '00000000-0000-4000-8000-000000000002';
    const unused = '00000000-0000-4000-8000-000000000003';
    const codebook = {
      node: {
        [person]: {
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          label: 'default',
        },
      },
      layouts: {
        [closeness]: { name: 'closeness' },
        [unused]: { name: 'unused' },
      },
    };
    const sociogram = {
      id: '00000000-0000-4000-8000-000000000004',
      type: 'Sociogram',
      label: { en: 'Closeness' },
      subject: { entity: 'node', types: [person] },
      layout: closeness,
      background: { concentricCircles: 3 },
      prompts: [
        {
          id: '00000000-0000-4000-8000-000000000005',
          text: { en: 'Place people' },
        },
      ],
    };
    mockFindMany.mockResolvedValue([row(codebook, { stages: [sociogram] })]);

    const protocols = await Effect.runPromise(getProtocols);

    expect(protocols['protocol-hash']?.layoutNodeTypes).toEqual({
      [closeness]: [person],
      [unused]: [],
    });
  });

  // An export run against an empty stand-in for the codebook would drop every
  // variable's name from the file. The batch route reports and closes the
  // stream only for a typed failure, so this must not be a thrown defect.
  it.each([
    ['a codebook that does not parse', { node: { person: 'not a type' } }],
    ['a missing codebook', null],
  ])('fails the export with a typed error for %s', async (_case, codebook) => {
    mockFindMany.mockResolvedValue([row(codebook)]);

    const error = await Effect.runPromise(Effect.flip(getProtocols));

    expect(error).toBeInstanceOf(DatabaseError);
  });

  it.each([
    ['languages that do not parse', { localization: { locales: 'en' } }],
    [
      'wording that does not parse',
      { interfaceText: { messages: { defaultNodeLabel: 'Node' } } },
    ],
  ])('fails the export with a typed error for %s', async (_case, extra) => {
    mockFindMany.mockResolvedValue([row(emptyCodebook, extra)]);

    const error = await Effect.runPromise(Effect.flip(getProtocols));

    expect(error).toBeInstanceOf(DatabaseError);
  });
});
