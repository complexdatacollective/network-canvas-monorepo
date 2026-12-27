import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type CurrentProtocol,
  dynamicValueNameFor,
  type NodeDefinition,
  type Panel,
} from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { createInitialNetwork } from '../../contract/network';
import type { ProtocolPayload } from '../../contract/types';
import protocolReducer from '../../store/modules/protocol';
import sessionReducer from '../../store/modules/session';
import uiReducer from '../../store/modules/ui';
import { getPanelNodes } from '../name-generator';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NAME = testVariableId('name');
const CLOSE = testVariableId('close');
const PROMPT = testId('people-prompt');
const PLACES = testId('dynamic places');
const NUMBER_OF_PLACES = testId('function number of places');
const COUNTING_PLACES = {
  [NUMBER_OF_PLACES]: { function: 'numberOfNodes', nodeType: PLACE },
} as const;

const rootReducer = combineReducers({
  session: sessionReducer,
  protocol: protocolReducer,
  ui: uiReducer,
});

const definition = (name: string) =>
  withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
    name,
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    variables: {
      [NAME]: { name: 'Name', type: 'text' },
      [CLOSE]: { name: 'Close', type: 'boolean' },
    },
  });

const protocolState: ProtocolPayload = {
  id: 'protocol',
  hash: 'hash',
  importedAt: '2026-12-16T00:00:00.000Z',
  assets: [],
  name: 'Test protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    node: { [PERSON]: definition('Person'), [PLACE]: definition('Place') },
    edge: {},
    ego: { variables: {} },
    interview: {
      functions: COUNTING_PLACES,
      dynamicAttributes: {
        [PLACES]: {
          name: 'places',
          type: 'number',
          value: {
            value: dynamicValueNameFor({
              kind: 'function',
              id: NUMBER_OF_PLACES,
            }),
          },
        },
      },
    },
  },
  stages: [
    {
      id: testId('people'),
      type: 'NameGeneratorQuickAdd',
      label: 'People',
      subject: { entity: 'node', types: [PERSON] },
      quickAdd: asEntityAttributeReference(NAME),
      functions: COUNTING_PLACES,
      prompts: [{ id: PROMPT, text: { en: 'People' } }],
    },
  ] satisfies CurrentProtocol['stages'],
};

const node = (
  id: string,
  close: boolean,
  promptIDs: string[] = [],
  type = PERSON,
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type,
  promptIDs,
  [entityAttributesProperty]: { [CLOSE]: close },
});

const store = configureStore({
  reducer: rootReducer,
  preloadedState: {
    session: {
      id: 'session',
      startTime: '2026-12-16T00:00:00.000Z',
      finishTime: null,
      exportTime: null,
      lastUpdated: '2026-12-16T00:00:00.000Z',
      promptIndex: 0,
      network: {
        ...createInitialNetwork(),
        nodes: [
          node('on-prompt', true, [PROMPT]),
          node('close', true, [testId('earlier')]),
          node('distant', false),
          node('place', true, [], PLACE),
        ],
      },
    },
    protocol: protocolState,
  },
});

const listed = (panel: Panel) =>
  getPanelNodes(panel, null)(store.getState(), 0).map(
    (entry) => entry[entityPrimaryKeyProperty],
  );

describe('getPanelNodes for a panel that lists the network', () => {
  const panel = {
    id: testId('panel'),
    title: { en: 'People you know' },
    dataSource: 'existing',
  } as Panel;

  it('lists the people of the stage’s node type who are not on the prompt', () => {
    expect(listed(panel)).toEqual(['close', 'distant']);
  });

  it('keeps only the people whom the panel’s filter keeps', () => {
    expect(
      listed({
        ...panel,
        filter: {
          rules: [
            {
              id: testId('close-rule'),
              type: 'node',
              options: {
                type: PERSON,
                attribute: asEntityAttributeReference(CLOSE),
                operator: 'EXACTLY',
                value: true,
              },
            },
          ],
        },
      } as Panel),
    ).toEqual(['close']);
  });

  // The panel is given only people, but the interview has one place.
  it.each([
    [
      'a dynamic attribute of the interview',
      { type: 'interview', options: { attribute: PLACES } },
    ],
    [
      'a function of the stage',
      { type: 'function', options: { function: NUMBER_OF_PLACES } },
    ],
  ])('tests %s in the panel’s filter', (_, { type, options }) => {
    const listedWhenPlacesAre = (value: number) =>
      listed({
        ...panel,
        filter: {
          rules: [
            {
              id: testId('places-rule'),
              type,
              options: { ...options, operator: 'EXACTLY', value },
            },
          ],
        },
      } as Panel);
    expect(listedWhenPlacesAre(1)).toEqual(['close', 'distant']);
    expect(listedWhenPlacesAre(2)).toEqual([]);
  });
});

describe('getPanelNodes for a panel that lists a data file', () => {
  it('lists the rows whose keys no node of the stage’s node types has', () => {
    const panel = {
      id: testId('roster-panel'),
      title: { en: 'Roster' },
      dataSource: testId('roster'),
    } as Panel;
    const rows = [
      node('on-prompt', false),
      node('close', false),
      node('place', false),
      node('new', false),
    ];

    expect(
      getPanelNodes(panel, rows)(store.getState(), 0).map(
        (entry) => entry[entityPrimaryKeyProperty],
      ),
    ).toEqual(['place', 'new']);
  });
});
