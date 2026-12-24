import { Effect } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@codaco/network-exporters/errors';
import { ProtocolRepository } from '@codaco/network-exporters/services/ProtocolRepository';
import { withDefaultNodeLabel } from '@codaco/protocol-validation';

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

  // The export works out the dynamic attributes from them.
  it('keeps the dynamic attributes of the codebook, those of the interview too', async () => {
    const people = '00000000-0000-4000-8000-000000000011';
    const born = '00000000-0000-4000-8000-000000000012';
    const codebook = {
      ...emptyCodebook,
      ego: {
        dynamicAttributes: {
          [born]: {
            name: 'born',
            type: 'datetime',
            value: { date: '2000-01-02' },
          },
        },
      },
      interview: {
        dynamicAttributes: {
          [people]: { name: 'people', type: 'number', value: { number: 3 } },
        },
      },
    };
    mockFindMany.mockResolvedValue([row(codebook)]);

    const protocols = await Effect.runPromise(getProtocols);

    expect(protocols['protocol-hash']?.codebook).toEqual(codebook);
  });

  // GraphML labels each node with its Label in the protocol's default
  // language.
  it("hands over a schema 9 protocol's languages", async () => {
    const localization = { defaultLocale: 'fr', locales: ['en', 'fr'] };
    mockFindMany.mockResolvedValue([row(emptyCodebook, { localization })]);

    const protocols = await Effect.runPromise(getProtocols);

    expect(protocols['protocol-hash']).toMatchObject({ localization });
  });

  it('gives each layout the node types its stages place in it', async () => {
    const person = '00000000-0000-4000-8000-000000000001';
    const closeness = '00000000-0000-4000-8000-000000000002';
    const unused = '00000000-0000-4000-8000-000000000003';
    const codebook = {
      node: {
        [person]: withDefaultNodeLabel({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
        }),
      },
      layouts: {
        [closeness]: { name: 'closeness' },
        [unused]: { name: 'unused' },
      },
    };
    const sociogram = {
      id: '00000000-0000-4000-8000-000000000004',
      type: 'Sociogram',
      label: 'Closeness',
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
    ['wording that does not parse', { interfaceText: { messages: 'Node' } }],
  ])('fails the export with a typed error for %s', async (_case, extra) => {
    mockFindMany.mockResolvedValue([row(emptyCodebook, extra)]);

    const error = await Effect.runPromise(Effect.flip(getProtocols));

    expect(error).toBeInstanceOf(DatabaseError);
  });
});
