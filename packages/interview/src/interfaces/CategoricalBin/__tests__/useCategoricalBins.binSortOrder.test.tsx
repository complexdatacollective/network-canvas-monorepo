import { configureStore } from '@reduxjs/toolkit';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import protocol from '../../../store/modules/protocol';
import session from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import { useCategoricalBins } from '../useCategoricalBins';

const NODE_TYPE = testTypeId('person');
const CAT_VAR = testVariableId('cat');
const NAME_VAR = testVariableId('name');
const AGE_VAR = testVariableId('age');

const makeNode = (
  id: string,
  attributes: Record<string, string | number | string[]>,
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: attributes,
});

// Two binned nodes share bin 'a'; their bucket order (name asc) is the reverse
// of their bin order (age desc). One uncategorised node lands in the drawer.
// Categorical attributes are stored as arrays of selected option values.
const nodes: NcNode[] = [
  makeNode('alice', { [CAT_VAR]: ['a'], [NAME_VAR]: 'alice', [AGE_VAR]: 30 }),
  makeNode('bob', { [CAT_VAR]: ['a'], [NAME_VAR]: 'bob', [AGE_VAR]: 50 }),
  makeNode('carol', { [NAME_VAR]: 'carol', [AGE_VAR]: 40 }),
  makeNode('dave', { [NAME_VAR]: 'dave', [AGE_VAR]: 20 }),
];

function makeWrapper(networkNodes: NcNode[] = nodes) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: networkNodes,
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          node: {
            [NODE_TYPE]: withDefaultNodeLabel({
              name: 'person',
              variables: {
                [CAT_VAR]: {
                  name: 'cat',
                  type: 'categorical',
                  options: [
                    { label: { en: 'A' }, value: 'a' },
                    { label: { en: 'B' }, value: 'b' },
                  ],
                },
                [NAME_VAR]: {
                  name: 'name',
                  type: 'text',
                },
                [AGE_VAR]: {
                  name: 'age',
                  type: 'number',
                },
              },
            }),
          },
        },
        stages: [
          {
            id: 'stage1',
            type: 'CategoricalBin',
            label: { en: 'Categorise' },
            subject: { entity: 'node', types: [NODE_TYPE] },
            prompts: [
              {
                id: 'prompt1',
                text: { en: 'sort me' },
                variable: CAT_VAR,
                bucketSortOrder: [{ property: NAME_VAR, direction: 'asc' }],
                binSortOrder: [{ property: AGE_VAR, direction: 'desc' }],
              },
            ],
          },
        ],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            {children}
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>
    );
  };
}

describe('useCategoricalBins sort order', () => {
  it('orders within-bin nodes by binSortOrder, not bucketSortOrder', () => {
    const { result } = renderHook(() => useCategoricalBins(), {
      wrapper: makeWrapper(),
    });

    const binA = result.current.bins.find((bin) => bin.value === 'a');
    expect(binA).toBeDefined();
    // age desc => bob (50) before alice (30); bucketSortOrder (name asc) would
    // have produced [alice, bob].
    expect(binA!.nodes.map((n) => n[entityPrimaryKeyProperty])).toEqual([
      'bob',
      'alice',
    ]);
  });

  it('orders the uncategorised drawer by bucketSortOrder', () => {
    const { result } = renderHook(() => useCategoricalBins(), {
      wrapper: makeWrapper(),
    });

    // name asc => carol before dave.
    expect(
      result.current.uncategorisedNodes.map((n) => n[entityPrimaryKeyProperty]),
    ).toEqual(['carol', 'dave']);
  });
});

describe('useCategoricalBins placement', () => {
  /**
   * A value no bin offers (an option since removed from the codebook) would
   * otherwise leave the node in no bin and out of the drawer, where the
   * participant could neither see nor place it, and where a stage requiring
   * every node to be placed would count it as placed.
   */
  it('keeps a node whose value matches no bin in the drawer', () => {
    const { result } = renderHook(() => useCategoricalBins(), {
      wrapper: makeWrapper([
        ...nodes,
        makeNode('erin', {
          [CAT_VAR]: ['z'],
          [NAME_VAR]: 'erin',
          [AGE_VAR]: 60,
        }),
      ]),
    });

    expect(
      result.current.uncategorisedNodes.map((n) => n[entityPrimaryKeyProperty]),
    ).toEqual(['carol', 'dave', 'erin']);
    expect(
      result.current.bins.flatMap((bin) =>
        bin.nodes.map((n) => n[entityPrimaryKeyProperty]),
      ),
    ).not.toContain('erin');
  });
});
