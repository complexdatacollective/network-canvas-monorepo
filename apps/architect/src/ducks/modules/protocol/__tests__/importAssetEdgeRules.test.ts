import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixtureTypeId } from '@codaco/protocol-builder/testing/protocolFixture';
import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';

import { importAssetAsync } from '../assetManifest';

// Only the durable write is replaced: the file is judged by the real readers
// against the open protocol's codebook, so these tests fail if the import
// stops passing that codebook.
vi.mock('~/utils/assetUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/assetUtils')>()),
  saveAssetWithFallback: vi.fn(() => Promise.resolve({ persisted: true })),
}));

const { saveAssetWithFallback } = await import('~/utils/assetUtils');
const mockedSaveAssetWithFallback = vi.mocked(saveAssetWithFallback);

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');

/** The fixture, with `knows` allowed to join only two people. */
const withKnowsBetweenPeople = () => {
  const protocol = CurrentProtocolSchema.parse(allInterfaces);
  const knows = protocol.codebook.edge?.[KNOWS];
  if (knows === undefined) throw new Error('the fixture has no knows type');
  return {
    ...protocol,
    codebook: {
      ...protocol.codebook,
      edge: {
        ...protocol.codebook.edge,
        [KNOWS]: {
          ...knows,
          endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
        },
      },
    },
  };
};

const createTestStore = (
  protocol = CurrentProtocolSchema.parse(allInterfaces),
) => {
  const store = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(setActiveProtocol(protocol));
  return store;
};

const node = (_uid: string, type: string = PERSON) => ({
  _uid,
  type,
  attributes: { name: _uid },
});
const edge = (from: string, to: string) => ({
  from,
  to,
  type: KNOWS,
  attributes: {},
});

describe('importing a network whose edges the codebook does not allow', () => {
  let store: ReturnType<typeof createTestStore>;

  const importNetwork = (network: unknown) =>
    store.dispatch(
      importAssetAsync({
        file: new File([JSON.stringify(network)], 'network.json'),
      }),
    );

  beforeEach(() => {
    store = createTestStore();
    vi.clearAllMocks();
  });

  it('judges the edges by the open protocol’s codebook and names the first refused edge', async () => {
    const result = await importNetwork({
      nodes: [node('a'), node('b')],
      edges: [edge('a', 'b'), edge('b', 'b'), edge('a', 'a')],
    });

    expect(result.type).toBe('assetManifest/importAssetAsync/rejected');
    expect(result.payload).toMatchObject({
      filename: 'network.json',
      code: 'EDGE_RULES',
      message:
        'Edge 2 in this network file connects a node to itself, which the codebook does not allow. One other edge in the file is not allowed either.',
    });
    expect(mockedSaveAssetWithFallback).not.toHaveBeenCalled();
    expect(
      Object.keys(store.getState().activeProtocol.present?.assetManifest ?? {}),
    ).toEqual(
      Object.keys(
        CurrentProtocolSchema.parse(allInterfaces).assetManifest ?? {},
      ),
    );
  });

  it('says which earlier edge a repeated edge repeats', async () => {
    const result = await importNetwork({
      nodes: [node('a'), node('b')],
      edges: [edge('a', 'b'), edge('b', 'a')],
    });

    expect(result.payload).toMatchObject({
      code: 'EDGE_RULES',
      message:
        'Edge 2 in this network file repeats edge 1: both connect the same nodes with the same edge type, and an edge can be listed only once.',
    });
  });

  it('says which node types an edge joins that its edge type does not allow, in the order the edge names them', async () => {
    store = createTestStore(withKnowsBetweenPeople());
    const result = await importNetwork({
      nodes: [node('a'), node('m', FAMILY_MEMBER)],
      edges: [edge('a', 'm')],
    });

    expect(result.payload).toMatchObject({
      code: 'EDGE_RULES',
      message:
        'Edge 1 in this network file connects a node of type person to a node of type family member, which its edge type does not allow.',
    });
  });

  const OTHERS = [
    [0, ''],
    [1, ' One other edge in the file is not allowed either.'],
    [2, ' 2 other edges in the file are not allowed either.'],
  ] as const;

  it.each(OTHERS)(
    'says that an edge names a node the file does not contain, with %i other refused edges',
    async (others, sentence) => {
      const result = await importNetwork({
        nodes: [node('a'), node('b')],
        edges: [
          edge('a', 'missing'),
          ...[edge('b', 'b'), edge('a', 'a')].slice(0, others),
        ],
      });

      expect(result.payload).toMatchObject({
        code: 'EDGE_RULES',
        message: `Edge 1 in this network file connects a node that is not in the file.${sentence}`,
      });
    },
  );

  it.each(OTHERS)(
    'says which node types an edge joins that its edge type does not allow, with %i other refused edges',
    async (others, sentence) => {
      store = createTestStore(withKnowsBetweenPeople());
      const result = await importNetwork({
        nodes: [node('a'), node('m', FAMILY_MEMBER), node('n', FAMILY_MEMBER)],
        edges: [
          edge('a', 'm'),
          ...[edge('a', 'n'), edge('m', 'n')].slice(0, others),
        ],
      });

      expect(result.payload).toMatchObject({
        code: 'EDGE_RULES',
        message: `Edge 1 in this network file connects a node of type person to a node of type family member, which its edge type does not allow.${sentence}`,
      });
    },
  );
});
