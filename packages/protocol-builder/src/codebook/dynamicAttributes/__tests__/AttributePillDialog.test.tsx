import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  PERSON,
  PillHarness,
} from '../../../testing/CodebookDefinitionStoryHost.tsx';
import { AttributePillDialog } from '../AttributePillDialog.tsx';

const WEIGHT = testId('dynamic attribute/weight');

const openPill = async (readOnly: boolean) => {
  const user = userEvent.setup();
  render(
    <CodebookDefinitionStoryHost
      person={(person) => ({
        ...person,
        dynamicAttributes: {
          [WEIGHT]: { name: 'weight', type: 'number', value: { number: 2 } },
        },
      })}
    >
      <PillHarness
        roles={['node']}
        types={{ node: PERSON }}
        valueName={dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: 'node',
          id: WEIGHT,
        })}
        Editor={AttributePillDialog}
        readOnly={readOnly}
      />
    </CodebookDefinitionStoryHost>,
  );
  // Opened once the protocol has loaded, as a researcher would see it.
  await waitFor(() =>
    expect(screen.getByTestId('pill')).toHaveTextContent('weight'),
  );
  await user.click(screen.getByTestId('pill'));
  return { user, dialog: await screen.findByRole('dialog') };
};

describe('the pill of a dynamic attribute', () => {
  it('opens the editor of the attribute, whose name the pill then shows', async () => {
    const { user, dialog } = await openPill(false);
    expect(dialog).toHaveAccessibleName('Dynamic attribute for person nodes');
    const name = within(dialog).getByRole('textbox', { name: /^Name/ });
    await user.clear(name);
    await user.type(name, 'mass');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('pill')).toHaveTextContent('mass');
  });

  it('says what the value is, with nothing to change, in text that cannot be edited', async () => {
    const { user, dialog } = await openPill(true);
    expect(dialog).toHaveAccessibleName('weight');
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(dialog).toHaveTextContent('2');
    const [close] = within(dialog)
      .getAllByRole('button', { name: /Close/ })
      .slice(-1);
    if (close === undefined) throw new Error('The dialog has no Close button');
    await user.click(close);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
