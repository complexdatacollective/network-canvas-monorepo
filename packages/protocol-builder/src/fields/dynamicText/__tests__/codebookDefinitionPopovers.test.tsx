import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentType } from 'react';
import { describe, expect, it } from 'vitest';

import { dynamicValueNameFor } from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  PERSON,
  PillHarness,
} from '../../../codebook/codebookDefinitionStoryHost.tsx';
import { useCodebookDynamicAttributes } from '../../../localization/useCodebookDynamicAttributes.ts';
import { testId } from '../../../testing/testId.ts';
import type { ValuePopoverProps } from '../codebookDefinitionSlot.ts';
import { DynamicAttributePopover } from '../DynamicAttributePopover.tsx';
import { LabelPopover } from '../LabelPopover.tsx';

const NICKNAME = testId('dynamic attribute/nickname');
const NICKNAME_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: NICKNAME,
});
const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });

/** A write to the codebook made elsewhere, such as by a collaborator. */
let writeElsewhere: (() => Promise<unknown>) | undefined;

function ElsewhereWriter() {
  const { saveDynamicAttribute, saveLabel } = useCodebookDynamicAttributes();
  writeElsewhere = async () => {
    await saveDynamicAttribute(
      { entity: 'node', type: PERSON },
      NICKNAME,
      { name: 'Nickname', text: { 'en-US': 'Buddy' } },
      { conditions: {}, functions: {} },
    );
    await saveLabel(
      PERSON,
      { 'en-US': 'Someone else' },
      { conditions: {}, functions: {} },
    );
  };
  return null;
}

const renderPill = ({
  valueName,
  Popover,
  readOnly = false,
}: Readonly<{
  valueName: string;
  Popover: ComponentType<ValuePopoverProps>;
  readOnly?: boolean;
}>) => {
  const user = userEvent.setup();
  render(
    <CodebookDefinitionStoryHost
      person={(person) => ({
        ...person,
        label: { 'en-US': 'Somebody' },
        dynamicAttributes: {
          [NICKNAME]: { name: 'Nickname', text: { 'en-US': 'Pal' } },
        },
      })}
    >
      <PillHarness
        roles={['node']}
        types={{ node: PERSON }}
        valueName={valueName}
        Popover={Popover}
        readOnly={readOnly}
      />
      <ElsewhereWriter />
    </CodebookDefinitionStoryHost>,
  );
  return user;
};

const stored = () => screen.getByTestId('stored');

const openPill = async (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) => {
  // Opened once the protocol has loaded, as a researcher would see it.
  await waitFor(() => expect(stored()).toHaveTextContent('Somebody'));
  await user.click(screen.getByTestId('pill'));
  return screen.findByRole('dialog', { name });
};

describe('the popover of a dynamic attribute’s pill', () => {
  it('can only be read in text that cannot be changed, and closes', async () => {
    const user = renderPill({
      valueName: NICKNAME_VALUE,
      Popover: DynamicAttributePopover,
      readOnly: true,
    });
    const dialog = await openPill(user, 'Nickname');

    expect(
      within(dialog).getByRole('textbox', { name: 'Name' }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole('textbox', { name: 'Value' }),
    ).toHaveAttribute('contenteditable', 'false');
    expect(
      within(dialog).queryByRole('button', {
        name: 'Remove from this wording',
      }),
    ).toBeNull();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('writes nothing when it closes without changes, even after the codebook changed elsewhere', async () => {
    const user = renderPill({
      valueName: NICKNAME_VALUE,
      Popover: DynamicAttributePopover,
    });
    const dialog = await openPill(user, 'Nickname');

    await act(async () => {
      await writeElsewhere?.();
    });
    await waitFor(() => expect(stored()).toHaveTextContent('Buddy'));

    await user.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(stored()).toHaveTextContent('Buddy');
    expect(stored()).not.toHaveTextContent('Pal');
  });
});

describe('the popover of a node’s Label pill', () => {
  it('can only be read in text that cannot be changed, and closes', async () => {
    const user = renderPill({
      valueName: NODE_LABEL,
      Popover: LabelPopover,
      readOnly: true,
    });
    const dialog = await openPill(user, 'Label of a node type');

    expect(
      within(dialog).getByRole('textbox', { name: /Label/ }),
    ).toHaveAttribute('contenteditable', 'false');
    expect(
      within(dialog).getByRole('button', { name: 'Use the default label' }),
    ).toBeDisabled();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('writes nothing when it closes without changes, even after the codebook changed elsewhere', async () => {
    const user = renderPill({ valueName: NODE_LABEL, Popover: LabelPopover });
    const dialog = await openPill(user, 'Label of a node type');

    await act(async () => {
      await writeElsewhere?.();
    });
    await waitFor(() => expect(stored()).toHaveTextContent('Someone else'));

    await user.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(stored()).toHaveTextContent('Someone else');
    expect(stored()).not.toHaveTextContent('Somebody');
  });
});
