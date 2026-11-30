import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

import { testVariableId } from '../../../__tests__/testIds';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  NAME_VARIABLE,
  NODE_TYPE,
} from '../../Anonymisation/__tests__/encryptionFixtures';
import DrawerNode from '../DrawerNode';

// The name each drag of a drawer node is announced by.
const announced = vi.hoisted(() => ({ names: [] as (string | undefined)[] }));
vi.mock('@codaco/fresco-ui/dnd/dnd', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@codaco/fresco-ui/dnd/dnd')>();
  return {
    ...actual,
    useDragSource: (
      options: Parameters<typeof actual.useDragSource>[0],
    ): ReturnType<typeof actual.useDragSource> => {
      announced.names.push(options.announcedName);
      return {
        dragProps: {
          ref: () => undefined,
          onPointerDown: () => undefined,
          onKeyDown: () => undefined,
        },
        isDragging: false,
      };
    },
  };
});
// Only the drag is tested here, not the node it shows.
vi.mock('../../../components/ConnectedNode', () => ({
  ConnectedMotionNode: () => null,
}));

beforeEach(() => {
  announced.names.length = 0;
});

const NOTE_VARIABLE = testVariableId('note');

const variables: Record<string, Variable> = {
  [NAME_VARIABLE]: { name: 'name', type: 'text', component: 'Text' },
  [NOTE_VARIABLE]: { name: 'note', type: 'text', component: 'Text' },
};

/** A Label that shows only the note, which comes out blank without one. */
const noteLabel: Label = {
  logic: 'same',
  wording: {
    everyLanguage: `{${dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: NOTE_VARIABLE,
    })}}`,
  },
};

const person = (
  id: string,
  attributes: NcNode[typeof entityAttributesProperty],
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: attributes,
});

function renderDrawerNode(node: NcNode) {
  const store = createEncryptionStore([node], undefined, variables, {
    personType: { label: noteLabel },
  });
  render(
    <Provider store={store}>
      <TestProtocolLocalization>
        <DrawerNode node={node} />
      </TestProtocolLocalization>
    </Provider>,
  );
}

describe('DrawerNode', () => {
  it('announces a drag of a node whose Label comes out blank in plain words', () => {
    renderDrawerNode(person('a', { [NAME_VARIABLE]: 'Ada' }));

    expect(announced.names.at(-1)).toBe('Item without a name');
  });

  it('announces a drag of a node by its label', () => {
    renderDrawerNode(person('b', { [NOTE_VARIABLE]: 'Bee' }));

    expect(announced.names.at(-1)).toBe('Bee');
  });
});
