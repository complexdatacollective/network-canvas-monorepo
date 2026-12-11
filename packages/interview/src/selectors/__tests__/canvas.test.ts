import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type CurrentProtocol,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import type { ProtocolPayload } from '../../contract/types';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import { getPlacedNodes, getUnplacedNodes } from '../canvas';

const PERSON = testTypeId('person');
const LAYOUT = testVariableId('layout');

describe('Sociogram placement selectors', () => {
  it('classifies a node with no layout key as unplaced', () => {
    const layoutVariable = asEntityAttributeReference(LAYOUT);
    const protocolState: ProtocolPayload = {
      id: 'protocol',
      hash: 'hash',
      importedAt: '2026-08-12T00:00:00.000Z',
      assets: [],
      name: 'Test protocol',
      schemaVersion: 9,
      localization: { defaultLocale: 'en', locales: ['en'] },
      codebook: {
        node: {
          [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
            name: 'Person',
            color: 'node-color-seq-1',
            shape: { default: 'circle' },
            variables: {
              [LAYOUT]: {
                name: 'Layout',
                type: 'layout',
              },
            },
          }),
        },
        edge: {},
        ego: { variables: {} },
      },
      stages: [
        {
          id: testId('sociogram'),
          type: 'Sociogram',
          label: { en: 'Sociogram' },
          background: { concentricCircles: 4 },
          subject: { entity: 'node', type: PERSON },
          prompts: [
            {
              id: testId('prompt'),
              text: { en: 'Arrange people' },
              layout: { layoutVariable },
            },
          ],
        },
      ] satisfies CurrentProtocol['stages'],
    };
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

    const store = configureStore({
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
            nodes: [missingLayoutNode, placedNode],
            edges: [],
          },
        },
        protocol: protocolState,
      },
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
