import { act, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  type Codebook,
  dynamicValueNameFor,
  type LocalizedString,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  alterFormStages,
  createEncryptionStore,
  NODE_TYPE,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import { addEdge, deleteNode } from '../../store/modules/session';
import { DynamicValueEntity, StageDynamicValues } from '../DynamicValueScope';

const AGE = testVariableId('age');
const VARIABLES: Record<string, Variable> = {
  [AGE]: { name: 'age', type: 'number', component: 'Number' },
};
const PLACE_IN_LIST = testId('dynamic attribute place in list');
const placeInList = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: PLACE_IN_LIST,
});
const NODE_NUMBER = testId('function node number');
const PEOPLE = testId('dynamic attribute people');
const people = dynamicValueNameFor({
  kind: 'interviewDynamicAttribute',
  id: PEOPLE,
});
const NUMBER_OF_PEOPLE = testId('function number of people');
const INTERVIEW_DAY = testId('dynamic attribute interview day');
const TODAY = testId('function today');
const nodeLabel = dynamicValueNameFor({ kind: 'label', role: 'node' });

const NODE: NcNode = {
  [entityPrimaryKeyProperty]: testId('node'),
  type: NODE_TYPE,
  [entityAttributesProperty]: { [AGE]: 30 },
};

function Text({ value }: { value: LocalizedString }) {
  const resolve = useResolveLocalizedString();
  return <p data-testid="text">{resolve(value).text}</p>;
}

/**
 * The first stage of an Alter Form protocol, with `text` shown on the node
 * it describes, which the interface shows as "Node 1". The node type has a
 * dynamic attribute that gives the node's Node number.
 */
function renderOnNode(text: string) {
  const store = createEncryptionStore([NODE], alterFormStages, VARIABLES, {
    personType: {
      functions: {
        [NODE_NUMBER]: { function: 'nodeNumber', about: 'node' },
      },
      dynamicAttributes: {
        [PLACE_IN_LIST]: {
          name: 'place in list',
          type: 'number',
          value: {
            value: dynamicValueNameFor({ kind: 'function', id: NODE_NUMBER }),
          },
        },
      },
    },
  });
  render(
    <Provider store={store}>
      <TestProtocolLocalization>
        <StageDynamicValues stage={store.getState().protocol.stages[0]}>
          <DynamicValueEntity
            attributes={{ node: NODE[entityAttributesProperty] }}
            ids={{ node: NODE[entityPrimaryKeyProperty] }}
            types={{ node: NODE_TYPE }}
            labels={{ node: 'Node 1' }}
          >
            <Text value={{ en: text }} />
          </DynamicValueEntity>
        </StageDynamicValues>
      </TestProtocolLocalization>
    </Provider>,
  );
}

describe('the network a stage’s text is given', () => {
  it('shows the label that the interface gives a node', () => {
    renderOnNode(`Regarding {${nodeLabel}}`);
    expect(screen.getByTestId('text')).toHaveTextContent(/^Regarding Node 1$/);
  });

  it('gives a dynamic attribute the Node number that it reads', () => {
    // Nothing on the stage declares Node number: only the node type does.
    renderOnNode(`Number {${placeInList}}`);
    expect(screen.getByTestId('text')).toHaveTextContent(/^Number 1$/);
  });
});

describe('the edges that text on a stage counts', () => {
  const KNOWS = testTypeId('knows');
  const EDGES = testId('function edges');
  const FRIENDS = testId('dynamic attribute friends');
  const counting = {
    [EDGES]: { function: 'numberOfEdges', about: 'node' },
  } as const;
  const showing = (name: string) => `{${name}}`;

  it.each([
    [
      'a function of the stage',
      showing(dynamicValueNameFor({ kind: 'function', id: EDGES })),
      { stage: counting, personType: {} },
    ],
    [
      'a dynamic attribute of the node type',
      showing(
        dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: 'node',
          id: FRIENDS,
        }),
      ),
      {
        stage: undefined,
        personType: {
          functions: counting,
          dynamicAttributes: {
            [FRIENDS]: {
              name: 'friends',
              type: 'number' as const,
              value: {
                value: dynamicValueNameFor({ kind: 'function', id: EDGES }),
              },
            },
          },
        },
      },
    ],
  ])(
    'are followed as the network changes, through %s',
    async (_how, shown, { stage: functions, personType }) => {
      const id = NODE[entityPrimaryKeyProperty];
      const other: NcNode = {
        ...NODE,
        [entityPrimaryKeyProperty]: testId('other node'),
      };
      const known: NcEdge = {
        [entityPrimaryKeyProperty]: testId('edge'),
        [entityAttributesProperty]: {},
        type: KNOWS,
        from: other[entityPrimaryKeyProperty],
        to: id,
      };
      const [alterForm] = alterFormStages;
      if (alterForm === undefined) throw new Error('No Alter Form');
      const store = createEncryptionStore(
        [NODE, other],
        [{ ...alterForm, ...(functions && { functions }) }],
        VARIABLES,
        {
          edges: [known],
          personType,
          edgeTypes: { [KNOWS]: { name: 'knows', color: 'edge-color-seq-1' } },
        },
      );
      render(
        <Provider store={store}>
          <TestProtocolLocalization>
            <StageDynamicValues stage={store.getState().protocol.stages[0]}>
              <DynamicValueEntity
                attributes={{ node: NODE[entityAttributesProperty] }}
                ids={{ node: id }}
                types={{ node: NODE_TYPE }}
              >
                <Text value={{ en: `Edges: ${shown}` }} />
              </DynamicValueEntity>
            </StageDynamicValues>
          </TestProtocolLocalization>
        </Provider>,
      );
      expect(screen.getByTestId('text')).toHaveTextContent(/^Edges: 1$/);

      await act(async () => {
        await store.dispatch(
          addEdge({
            from: id,
            to: other[entityPrimaryKeyProperty],
            type: KNOWS,
            currentStep: 0,
          }),
        );
      });
      expect(screen.getByTestId('text')).toHaveTextContent(/^Edges: 2$/);
    },
  );
});

describe('the network that text outside a stage is given', () => {
  const INTERVIEW: Codebook['interview'] = {
    functions: {
      [NUMBER_OF_PEOPLE]: { function: 'numberOfNodes', nodeType: NODE_TYPE },
    },
    dynamicAttributes: {
      [PEOPLE]: {
        name: 'people',
        type: 'number',
        value: {
          value: dynamicValueNameFor({
            kind: 'function',
            id: NUMBER_OF_PEOPLE,
          }),
        },
      },
    },
  };

  it('follows the network for a dynamic attribute of the interview that counts nodes', () => {
    const store = createEncryptionStore([NODE], alterFormStages, VARIABLES, {
      interview: INTERVIEW,
    });
    render(
      <Provider store={store}>
        <TestProtocolLocalization>
          <StageDynamicValues stage={undefined}>
            <Text value={{ en: `You named {${people}}.` }} />
          </StageDynamicValues>
        </TestProtocolLocalization>
      </Provider>,
    );
    expect(screen.getByTestId('text')).toHaveTextContent('You named 1.');

    act(() => {
      store.dispatch(deleteNode(NODE[entityPrimaryKeyProperty]));
    });
    expect(screen.getByTestId('text')).toHaveTextContent('You named 0.');
  });

  it('shows today’s date through a dynamic attribute of the interview', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-24T12:00:00'));
      const store = createEncryptionStore([], alterFormStages, VARIABLES, {
        interview: {
          functions: { [TODAY]: { function: 'today' } },
          dynamicAttributes: {
            [INTERVIEW_DAY]: {
              name: 'interview_day',
              type: 'datetime',
              value: {
                value: dynamicValueNameFor({ kind: 'function', id: TODAY }),
              },
            },
          },
        },
      });
      const day = dynamicValueNameFor({
        kind: 'interviewDynamicAttribute',
        id: INTERVIEW_DAY,
      });
      render(
        <Provider store={store}>
          <TestProtocolLocalization>
            <StageDynamicValues stage={undefined}>
              <Text value={{ en: `Today is {${day}}.` }} />
            </StageDynamicValues>
          </TestProtocolLocalization>
        </Provider>,
      );
      expect(screen.getByTestId('text')).toHaveTextContent(
        'Today is December 24, 2026.',
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
