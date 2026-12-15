import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import {
  type CurrentProtocol,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  edgeSourceProperty,
  edgeTargetProperty,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import type { ProtocolPayload } from '../../contract/types';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import { getEdges, getPlacedNodes, getUnplacedNodes } from '../canvas';

const PERSON = testTypeId('person');
const FRIEND = testTypeId('friend');
const COLLEAGUE = testTypeId('colleague');
const RELATIVE = testTypeId('relative');
const LAYOUT = testVariableId('layout');

type SociogramPrompt = Extract<
  CurrentProtocol['stages'][number],
  { type: 'Sociogram' }
>['prompts'][number];

/** A store on the first prompt of a one-stage Sociogram protocol. */
const sociogramStore = ({
  prompt,
  nodes = [],
  edges = [],
}: {
  prompt: SociogramPrompt;
  nodes?: NcNode[];
  edges?: NcEdge[];
}) => {
  const protocolState: ProtocolPayload = {
    id: 'protocol',
    hash: 'hash',
    importedAt: '2026-08-12T00:00:00.000Z',
    assets: [],
    name: 'Test protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {
      layouts: { [LAYOUT]: { name: 'Layout' } },
      node: {
        [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        }),
      },
      edge: {
        [FRIEND]: { name: 'Friend', color: 'edge-color-seq-1' },
        [COLLEAGUE]: { name: 'Colleague', color: 'edge-color-seq-2' },
        [RELATIVE]: { name: 'Relative', color: 'edge-color-seq-3' },
      },
      ego: { variables: {} },
    },
    stages: [
      {
        id: testId('sociogram'),
        type: 'Sociogram',
        label: { en: 'Sociogram' },
        background: { concentricCircles: 4 },
        subject: { entity: 'node', types: [PERSON] },
        layout: LAYOUT,
        prompts: [prompt],
      },
    ] satisfies CurrentProtocol['stages'],
  };

  return configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 'session',
        startTime: '2026-08-12T00:00:00.000Z',
        finishTime: null,
        exportTime: null,
        lastUpdated: '2026-08-12T00:00:00.000Z',
        promptIndex: 0,
        network: {
          ego: {
            [entityPrimaryKeyProperty]: 'ego',
            [entityAttributesProperty]: {},
          },
          nodes,
          edges,
        },
      },
      protocol: protocolState,
    },
  });
};

describe('Sociogram placement selectors', () => {
  it('classifies nodes as placed or unplaced by the stage layout', () => {
    const missingLayoutNode: NcNode = {
      [entityPrimaryKeyProperty]: 'missing-layout',
      type: PERSON,
      [entityAttributesProperty]: {},
    };
    const placedNode: NcNode = {
      [entityPrimaryKeyProperty]: 'placed',
      type: PERSON,
      [entityAttributesProperty]: {
        [LAYOUT]: { x: 0.5, y: 0.5 },
      },
    };

    const store = sociogramStore({
      prompt: { id: testId('prompt'), text: { en: 'Arrange people' } },
      nodes: [missingLayoutNode, placedNode],
    });

    expect(
      getUnplacedNodes(store.getState(), 0).map(
        (node) => node[entityPrimaryKeyProperty],
      ),
    ).toEqual(['missing-layout']);
    expect(
      getPlacedNodes(store.getState(), 0).map(
        (node) => node[entityPrimaryKeyProperty],
      ),
    ).toEqual(['placed']);
  });
});

describe('the edges a Sociogram prompt shows', () => {
  const edgeOf = (type: string): NcEdge => ({
    [entityPrimaryKeyProperty]: `${type}-edge`,
    type,
    [edgeSourceProperty]: 'ash',
    [edgeTargetProperty]: 'bea',
    [entityAttributesProperty]: {},
  });
  const edges = [edgeOf(FRIEND), edgeOf(COLLEAGUE), edgeOf(RELATIVE)];
  const shownTypes = (prompt: SociogramPrompt) =>
    getEdges(sociogramStore({ prompt, edges }).getState(), 0).map(
      (edge) => edge.type,
    );

  it('shows the edge types that the prompt displays', () => {
    expect(
      shownTypes({
        id: testId('prompt'),
        text: { en: 'Review your friends' },
        edges: { display: [FRIEND] },
      }),
    ).toEqual([FRIEND]);
  });

  it('shows the edge type that the prompt creates even when it is not displayed', () => {
    expect(
      shownTypes({
        id: testId('prompt'),
        text: { en: 'Connect colleagues' },
        edges: { create: COLLEAGUE, display: [] },
      }),
    ).toEqual([COLLEAGUE]);
    expect(
      shownTypes({
        id: testId('prompt'),
        text: { en: 'Connect colleagues' },
        edges: { create: COLLEAGUE, display: [RELATIVE] },
      }),
    ).toEqual([COLLEAGUE, RELATIVE]);
  });

  it('shows no edges on a prompt that neither displays nor creates any', () => {
    expect(
      shownTypes({ id: testId('prompt'), text: { en: 'Arrange people' } }),
    ).toEqual([]);
  });
});
