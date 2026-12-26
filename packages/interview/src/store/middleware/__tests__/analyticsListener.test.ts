import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it, vi } from 'vitest';

import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testTypeId } from '../../../__tests__/testIds';
import type { Tracker } from '../../../analytics/tracker';
import { unlockEncryption } from '../../../interfaces/Anonymisation/unlockEncryption';
import protocol from '../../modules/protocol';
import session, {
  addEdge,
  addNode,
  addNodesAndEdges,
  addNodeToPrompt,
  deleteEdge,
  deleteNode,
  removeNodeFromPrompt,
  restoreNetwork,
  restoreNode,
} from '../../modules/session';
import ui from '../../modules/ui';
import { createAnalyticsListenerMiddleware } from '../analyticsListener';

const VENUE = testTypeId('venue');
const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');

function makeTracker() {
  const track = vi.fn();
  const captureException = vi.fn<Tracker['captureException']>();
  return { track, captureException } satisfies Tracker;
}

function buildStore(
  tracker: Tracker,
  networkOverrides: { nodes?: unknown[]; edges?: unknown[] } = {},
) {
  return configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 'i1',
        startTime: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
        network: {
          ego: { _uid: 'ego' },
          nodes: networkOverrides.nodes ?? [],
          edges: networkOverrides.edges ?? [],
        },
        promptIndex: 0,
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          node: {
            [VENUE]: withDefaultNodeLabel({
              name: 'Venue',
              color: 'green',
              variables: {},
            }),
            [PERSON]: withDefaultNodeLabel({
              name: 'Person',
              color: 'blue',
              variables: {},
            }),
          },
          edge: { [KNOWS]: { name: 'Knows', color: 'red', variables: {} } },
        },
        stages: [
          { id: 's0', type: 'Information' },
          { id: 's1', type: 'NameGenerator', prompts: [{ id: 'p1' }] },
        ],
      } as never,
    },
    middleware: (g) =>
      g({ serializableCheck: false }).concat(
        createAnalyticsListenerMiddleware({ tracker }).middleware,
      ),
  });
}

describe('analyticsListener — global entity events', () => {
  it('emits node_added with node_id and the node type’s codebook position when addNode fulfills', async () => {
    const tracker = makeTracker();
    const store = buildStore(tracker);
    await store.dispatch(
      addNode({
        type: PERSON,
        attributeData: {},
        modelData: { stageId: 's1', promptId: 'p1' },
        currentStep: 1,
      } as never) as never,
    );
    expect(tracker.track).toHaveBeenCalledWith(
      'node_added',
      expect.objectContaining({
        node_id: expect.any(String),
        node_type_index: 1,
      }),
    );
  });

  it('emits node_added and edge_created for each entity a batch adds', async () => {
    const tracker = makeTracker();
    const store = buildStore(tracker);
    await store.dispatch(
      addNodesAndEdges({
        nodes: [
          { type: PERSON, modelData: { _uid: 'a' } },
          { type: PERSON, modelData: { _uid: 'b' } },
        ],
        edges: [{ from: 'a', to: 'b', type: KNOWS }],
        currentStep: 1,
      }),
    );

    const calls = tracker.track.mock.calls;
    expect(calls.filter(([name]) => name === 'node_added')).toEqual([
      ['node_added', { node_id: 'a', node_type_index: 1 }],
      ['node_added', { node_id: 'b', node_type_index: 1 }],
    ]);
    expect(calls.filter(([name]) => name === 'edge_created')).toEqual([
      ['edge_created', { edge_id: expect.any(String), edge_type_index: 0 }],
    ]);
  });

  it('emits node_added when undo or redo puts a removed node back', () => {
    const tracker = makeTracker();
    const store = buildStore(tracker);
    store.dispatch(
      restoreNode({
        [entityPrimaryKeyProperty]: 'node-1',
        type: PERSON,
        [entityAttributesProperty]: {},
      }),
    );
    expect(tracker.track).toHaveBeenCalledWith('node_added', {
      node_id: 'node-1',
      node_type_index: 1,
    });
  });

  it('reports what restoreNetwork brings back as added, and what it takes away as removed', () => {
    const tracker = makeTracker();
    const person = (id: string) => ({
      [entityPrimaryKeyProperty]: id,
      type: PERSON,
      [entityAttributesProperty]: {},
    });
    const knows = (id: string, from: string, to: string) => ({
      [entityPrimaryKeyProperty]: id,
      type: KNOWS,
      from,
      to,
      [entityAttributesProperty]: {},
    });
    const store = buildStore(tracker, {
      nodes: [person('kept'), person('gone')],
      edges: [knows('gone-edge', 'kept', 'gone')],
    });
    store.dispatch(
      restoreNetwork({
        nodes: [person('kept'), person('back')],
        edges: [knows('back-edge', 'kept', 'back')],
        stageMetadata: undefined,
      }),
    );
    expect(tracker.track.mock.calls).toEqual([
      ['node_added', { node_id: 'back', node_type_index: 1 }],
      ['node_removed', { node_id: 'gone' }],
      ['edge_created', { edge_id: 'back-edge', edge_type_index: 0 }],
      ['edge_removed', { edge_id: 'gone-edge' }],
    ]);
  });

  it('emits node_removed on deleteNode', () => {
    const tracker = makeTracker();
    const store = buildStore(tracker);
    store.dispatch(deleteNode('node-1') as never);
    expect(tracker.track).toHaveBeenCalledWith('node_removed', {
      node_id: 'node-1',
    });
  });

  it('emits edge_created with edge_id and the edge type’s codebook position when addEdge fulfills', async () => {
    const tracker = makeTracker();
    const store = buildStore(tracker, {
      nodes: [
        {
          _uid: 'a',
          type: PERSON,
          [entityAttributesProperty]: {},
          promptIDs: [],
          stageId: 's1',
        },
        {
          _uid: 'b',
          type: PERSON,
          [entityAttributesProperty]: {},
          promptIDs: [],
          stageId: 's1',
        },
      ],
    });
    await store.dispatch(
      addEdge({
        from: 'a',
        to: 'b',
        type: KNOWS,
        currentStep: 1,
      } as never) as never,
    );
    const edgeCall = tracker.track.mock.calls.find(
      ([n]) => n === 'edge_created',
    );
    expect(edgeCall).toBeTruthy();
    expect(edgeCall?.[1]).toMatchObject({
      edge_id: expect.any(String),
      edge_type_index: 0,
    });
  });

  it('emits edge_removed on deleteEdge', () => {
    const tracker = makeTracker();
    const store = buildStore(tracker);
    store.dispatch(deleteEdge('edge-1') as never);
    expect(tracker.track).toHaveBeenCalledWith('edge_removed', {
      edge_id: 'edge-1',
    });
  });

  it('emits node_added_to_prompt', async () => {
    const tracker = makeTracker();
    const store = buildStore(tracker, {
      nodes: [
        {
          _uid: 'n1',
          type: PERSON,
          [entityAttributesProperty]: {},
          promptIDs: [],
          stageId: 's1',
        },
      ],
    });
    await store.dispatch(
      addNodeToPrompt({
        nodeId: 'n1',
        promptAttributes: {},
        currentStep: 1,
      } as never) as never,
    );
    const call = tracker.track.mock.calls.find(
      ([n]) => n === 'node_added_to_prompt',
    );
    expect(call?.[1]).toMatchObject({ node_id: 'n1' });
  });

  it('emits node_removed_from_prompt', async () => {
    const tracker = makeTracker();
    const store = buildStore(tracker, {
      nodes: [
        {
          _uid: 'n1',
          type: PERSON,
          [entityAttributesProperty]: {},
          promptIDs: ['p1'],
          stageId: 's1',
        },
      ],
    });
    await store.dispatch(
      removeNodeFromPrompt({
        nodeId: 'n1',
        currentStep: 1,
      } as never) as never,
    );
    const call = tracker.track.mock.calls.find(
      ([n]) => n === 'node_removed_from_prompt',
    );
    expect(call?.[1]).toMatchObject({ node_id: 'n1' });
  });
});

describe('analyticsListener — anonymisation', () => {
  it('emits passphrase_set and passphrase_validation_failed without the passphrase', async () => {
    const tracker = makeTracker();
    const store = buildStore(tracker);

    await expect(unlockEncryption(store, 'DO_NOT_LEAK-1')).resolves.toBe(
      'chosen',
    );
    expect(tracker.track).toHaveBeenCalledWith('passphrase_set');

    tracker.track.mockClear();
    await expect(unlockEncryption(store, 'DO_NOT_LEAK-2')).resolves.toBe(
      'incorrect',
    );
    expect(tracker.track).toHaveBeenCalledWith('passphrase_validation_failed');
    expect(tracker.track).not.toHaveBeenCalledWith('passphrase_set');

    const allArgs = JSON.stringify(tracker.track.mock.calls);
    expect(allArgs).not.toContain('DO_NOT_LEAK');
  });
});
