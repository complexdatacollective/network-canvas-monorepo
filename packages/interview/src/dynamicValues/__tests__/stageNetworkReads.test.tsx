import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  type LocalizedString,
  type Variable,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../__tests__/testIds';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  alterFormStages,
  createEncryptionStore,
  NODE_TYPE,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import { DynamicValueEntity, StageDynamicValues } from '../DynamicValueScope';

// A node type with no name or label attribute, so its starting Label is
// "Node <number>".
const AGE = testVariableId('age');
const VARIABLES: Record<string, Variable> = {
  [AGE]: { name: 'age', type: 'number', component: 'Number' },
};
const REGARDING = testId('dynamic attribute regarding');
const regarding = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: REGARDING,
});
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
 * it describes, which the interface shows as "Node 1". The node type's
 * dynamic attribute "Regarding" shows the node's Label.
 */
function renderOnNode(text: string) {
  const store = createEncryptionStore([NODE], alterFormStages, VARIABLES, {
    personType: {
      ...defaultNodeLabel(englishNodeLabelWording()),
      dynamicAttributes: {
        [REGARDING]: { name: 'Regarding', text: { en: `{${nodeLabel}}` } },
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

  it('gives a dynamic attribute that shows the starting Label the Node number that it reads', () => {
    // Nothing on the stage or in the codebook declares Node number: only the
    // starting Label's fixed definitions read it.
    renderOnNode(`Regarding {${regarding}}`);
    expect(screen.getByTestId('text')).toHaveTextContent(/^Regarding Node 1$/);
  });
});
