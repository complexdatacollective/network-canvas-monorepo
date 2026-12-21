import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { dynamicValueNameFor } from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  PERSON,
  PillHarness,
} from '../../codebook/codebookDefinitionStoryHost.tsx';
import { testId } from '../../testing/testId.ts';
import { DynamicAttributePopover } from './DynamicAttributePopover.tsx';

const NICKNAME = testId('story/dynamic-attribute/nickname');
const NICKNAME_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: NICKNAME,
});

/**
 * The pill of the Person node type's dynamic attribute “Nickname”, in the
 * text of a stage about a Person node.
 */
function NicknamePill() {
  return (
    <CodebookDefinitionStoryHost
      person={(person) => ({
        ...person,
        dynamicAttributes: {
          [NICKNAME]: { name: 'Nickname', text: { 'en-US': 'Pal' } },
        },
      })}
    >
      <PillHarness
        roles={['node']}
        types={{ node: PERSON }}
        valueName={NICKNAME_VALUE}
        Popover={DynamicAttributePopover}
      />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Dynamic attribute popover',
  component: NicknamePill,
  parameters: {
    docs: {
      description: {
        component:
          'What the pill of a dynamic attribute opens in the text of a stage: its name and what it belongs to, a note that changes apply everywhere that it is used, its name and value, and “Remove from this wording”. Changes reach the codebook when the popover closes, or with the stage inside a stage editor. A popover whose changes cannot be kept stays open and says why.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NicknamePill>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPill = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  // Opened once the protocol has loaded, as a researcher would see it.
  await waitFor(() =>
    expect(canvas.getByTestId('stored')).toHaveTextContent('Nickname'),
  );
  await userEvent.click(canvas.getByTestId('pill'));
  const dialog = await body.findByRole('dialog', { name: 'Nickname' });
  // The popover starts its opening transition at opacity 0, and a busy
  // runner can read it before the first frame of that transition.
  await waitFor(() => expect(dialog).toBeVisible());
  return dialog;
};

/** A new name is written to the codebook when the popover closes. */
export const RenameAndClose: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement);
    const popover = within(dialog);
    await expect(
      popover.getByText('Dynamic attribute of person nodes'),
    ).toBeVisible();
    // The name and what it belongs to are above what scrolls in the
    // popover, so that they stay in sight.
    await expect(
      popover
        .getByRole('heading', { name: 'Nickname' })
        .closest('[data-pill-popover-heading]'),
    ).not.toBeNull();
    await expect(
      popover.getByText(
        'Changes apply everywhere that this dynamic attribute is used.',
      ),
    ).toBeVisible();
    await expect(
      popover.getByText(
        'Your changes are saved to the codebook when you close these settings.',
      ),
    ).toBeVisible();

    const name = popover.getByRole('textbox', { name: 'Name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Short name');
    // Nothing is written while the popover is open.
    await expect(canvas.getByTestId('stored')).toHaveTextContent('Nickname');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent('Short name'),
    );
  },
};

/** A popover without a name stays open and says why. */
export const NameRequired: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement);
    const popover = within(dialog);
    await userEvent.clear(popover.getByRole('textbox', { name: 'Name' }));
    await userEvent.keyboard('{Escape}');
    await expect(await popover.findByText('Enter a name.')).toBeVisible();
    await expect(dialog).toBeInTheDocument();
    await expect(canvas.getByTestId('stored')).toHaveTextContent('Nickname');
  },
};

/** A popover whose value has been emptied stays open and says why. */
export const ValueRequired: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement);
    const popover = within(dialog);
    await userEvent.click(popover.getByRole('textbox', { name: 'Value' }));
    // Wherever the click puts the caret.
    await userEvent.keyboard(
      `${'{Backspace}'.repeat('Pal'.length)}${'{Delete}'.repeat('Pal'.length)}`,
    );
    await userEvent.keyboard('{Escape}');
    await expect(await popover.findByText('Enter a value.')).toBeVisible();
    await expect(dialog).toBeInTheDocument();
    await expect(canvas.getByTestId('stored')).toHaveTextContent('Pal');
  },
};

/** “Remove from this wording” takes the pill out and keeps the attribute. */
export const RemoveFromThisWording: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dialog = await openPill(canvasElement);
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Remove from this wording' }),
    );
    await expect(canvas.getByTestId('removed')).toHaveTextContent('removed');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await expect(canvas.getByTestId('stored')).toHaveTextContent('Nickname');
  },
};
