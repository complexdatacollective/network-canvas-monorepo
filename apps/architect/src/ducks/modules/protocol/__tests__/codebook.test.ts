import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  asEntityAttributeReference,
  type Codebook,
  type CurrentProtocol,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';
import { developmentProtocol } from '~/templates/development-protocol';

import reducer, { deleteLayout, deleteTypeAsync } from '../codebook';

const PERSON = testTypeId('person');
describe('deleteTypeAsync', () => {
  it('deleteTypeAsync refuses a node type that a Composer node entry names', async () => {
    const SPARE = testTypeId('spare');
    const SPARE_NAME = testVariableId('spare_name');
    const base = structuredClone(developmentProtocol);
    const [layoutId] = Object.keys(base.codebook.layouts ?? {});
    const protocol: CurrentProtocol = {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          [SPARE]: {
            name: 'Spare',
            color: 'node-color-seq-1',
            ...defaultNodeLabel(englishNodeLabelWording()),
            shape: { default: 'circle' },
            variables: { [SPARE_NAME]: { name: 'name', type: 'text' } },
          },
        },
      },
      stages: [
        {
          id: testId('composer'),
          type: 'NetworkComposer',
          label: 'Network',
          layout: layoutId ?? '',
          background: { concentricCircles: 4 },
          nodes: [
            {
              id: testId('spare-entry'),
              subject: { entity: 'node', type: SPARE },
              label: { 'en-US': 'Add a spare' },
              quickAdd: asEntityAttributeReference(SPARE_NAME),
            },
          ],
        },
      ],
    };
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefault) =>
        getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    store.dispatch(protocolActions.setActiveProtocol(protocol));

    await expect(
      store.dispatch(deleteTypeAsync({ entity: 'node', type: SPARE })).unwrap(),
    ).rejects.toThrow(/in use/i);
    expect(getProtocol(store.getState())?.codebook.node?.[SPARE]).toBeDefined();
  });
});

describe('codebook.deleteLayout', () => {
  const MAP = testVariableId('map');
  const SPOT = testVariableId('spot');
  const PLACE = testTypeId('place');
  const nodeType = (
    name: string,
    rosterLayoutNames?: Record<string, string>,
  ): NonNullable<Codebook['node']>[string] => ({
    name,
    color: 'node-color-seq-1',
    ...defaultNodeLabel(englishNodeLabelWording()),
    shape: { default: 'circle' },
    ...(rosterLayoutNames === undefined ? {} : { rosterLayoutNames }),
  });

  it('removes the roster names that node types give the layout', () => {
    const next = reducer(
      {
        node: {
          [PERSON]: nodeType('Person', { Position: MAP }),
          [PLACE]: nodeType('Place', { Position: MAP, Spot: SPOT }),
        },
        layouts: { [MAP]: { name: 'map' }, [SPOT]: { name: 'spot' } },
      },
      deleteLayout({ layoutId: MAP }),
    );

    expect(next).toEqual({
      node: {
        [PERSON]: nodeType('Person'),
        [PLACE]: nodeType('Place', { Spot: SPOT }),
      },
      layouts: { [SPOT]: { name: 'spot' } },
    });
  });
});
