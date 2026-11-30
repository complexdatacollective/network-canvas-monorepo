import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  dynamicValueNameFor,
  type Label,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testVariableId } from '../../../../__tests__/testIds';
import { TestProtocolLocalization } from '../../../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  NODE_TYPE,
} from '../../../Anonymisation/__tests__/encryptionFixtures';
import ExternalNodeItem from '../ExternalNodeItem';

vi.mock('../../../../hooks/useCustomShapeSvgs', () => ({
  useCustomShapeSvgs: () => ({}),
}));

const NOTE_VARIABLE = testVariableId('note');

// No attribute's name contains "name" or "label", so the default Label
// falls back to the Node number.
const variables: Record<string, Variable> = {
  [NOTE_VARIABLE]: { name: 'note', type: 'text', component: 'Text' },
};

/** A row of a data file: not in the network, so it has no Node number. */
const row: NcNode = {
  [entityPrimaryKeyProperty]: 'row-1',
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NOTE_VARIABLE]: 'met at work' },
};

/** A Label that shows the row's note, which the row may lack. */
const noteLabel: Label = {
  en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NOTE_VARIABLE })}}`,
};

function renderItem(
  nodeNumber?: number,
  { node = row, label }: { node?: NcNode; label?: Label } = {},
) {
  const store = createEncryptionStore(
    [],
    undefined,
    variables,
    label === undefined ? undefined : { personType: { label } },
  );
  render(
    <Provider store={store}>
      <TestProtocolLocalization>
        <ExternalNodeItem
          node={node}
          itemProps={{ ref: () => undefined }}
          {...(nodeNumber === undefined ? {} : { nodeNumber })}
        />
      </TestProtocolLocalization>
    </Provider>,
  );
}

describe('ExternalNodeItem', () => {
  it('labels a data file row by its position in the panel', () => {
    renderItem(3);

    expect(screen.getByRole('button', { name: 'Node 3' })).toBeTruthy();
  });

  it('names a row whose Label comes out blank in plain words', () => {
    renderItem(3, {
      label: noteLabel,
      node: { ...row, [entityAttributesProperty]: {} },
    });

    expect(
      screen.getByRole('button', { name: 'Item without a name' }),
    ).toBeTruthy();
  });
});
