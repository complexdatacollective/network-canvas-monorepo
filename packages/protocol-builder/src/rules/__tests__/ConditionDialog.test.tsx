import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { Codebook } from '@codaco/protocol-validation';

import type { ConditionSubject } from '../../localization/conditionText.ts';
import { testTypeId, testVariableId } from '../../testing/testId.ts';
import ConditionDialog from '../ConditionDialog.tsx';

const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const KNOWS = testTypeId('knows');
const AGE = testVariableId('age');

const codebook: Codebook = {
  node: {
    [PERSON]: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: { [AGE]: { name: 'Age', type: 'number' } },
    },
    [VENUE]: {
      name: 'Venue',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: {},
    },
  },
  edge: { [KNOWS]: { name: 'Knows', color: 'edge-color-seq-1' } },
};

const NODE_RULE = 'Node - compare one of the attributes of the node.';

const openRuleTypes = async (subject: ConditionSubject) => {
  const user = userEvent.setup();
  render(
    <DialogProvider>
      <ConditionDialog
        open
        title="Edit the rules"
        condition={{ rules: [] }}
        aboutChoices={['dyadSource', 'dyadTarget']}
        codebook={codebook}
        subject={subject}
        allowEgoRules={false}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />
    </DialogProvider>,
  );
  await user.click(await screen.findByRole('button', { name: 'Add new rule' }));
  return user;
};

describe('ConditionDialog', () => {
  it('offers no node rule for census roles with two types', async () => {
    await openRuleTypes({ entity: 'node', types: [PERSON, VENUE] });
    expect(
      await screen.findByRole('radio', { name: /^Edges - / }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: NODE_RULE })).toBeNull();
  });

  it('offers a node rule for census roles with one type', async () => {
    await openRuleTypes({ entity: 'node', type: PERSON });
    expect(
      await screen.findByRole('radio', { name: NODE_RULE }),
    ).toBeInTheDocument();
  });
});
