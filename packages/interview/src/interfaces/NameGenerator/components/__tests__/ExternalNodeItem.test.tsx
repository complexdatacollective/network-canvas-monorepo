import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import {
  createEncryptionStore,
  NODE_TYPE,
} from '../../../Anonymisation/__tests__/encryptionFixtures';
import ExternalNodeItem from '../ExternalNodeItem';

vi.mock('../../../../hooks/useCustomShapeSvgs', () => ({
  useCustomShapeSvgs: () => ({}),
}));

/** A row of a data file: not in the network. */
const row: NcNode = {
  [entityPrimaryKeyProperty]: 'row-1',
  type: NODE_TYPE,
  [entityAttributesProperty]: {},
};

// The panel's list labels each row (see NodePanel.labels.test.tsx); the item
// shows the label it is given.
function renderItem(label: string) {
  render(
    <Provider store={createEncryptionStore([])}>
      <ExternalNodeItem
        node={row}
        itemProps={{ ref: () => undefined }}
        label={label}
      />
    </Provider>,
  );
}

describe('ExternalNodeItem', () => {
  it('shows the label the list gives it', () => {
    renderItem('Node 3');

    expect(screen.getByRole('button', { name: 'Node 3' })).toBeTruthy();
  });

  it('names a row whose Label comes out blank in plain words', () => {
    renderItem('');

    expect(
      screen.getByRole('button', { name: 'Item without a name' }),
    ).toBeTruthy();
  });
});
