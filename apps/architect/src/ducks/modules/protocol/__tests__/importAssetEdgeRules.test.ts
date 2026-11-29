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
const KNOWS = fixtureTypeId('edge', 'knows');

const createTestStore = () => {
  const store = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(setActiveProtocol(CurrentProtocolSchema.parse(allInterfaces)));
  return store;
};

const node = (_uid: string) => ({
  _uid,
  type: PERSON,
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
});
