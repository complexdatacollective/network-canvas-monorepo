import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import {
  dynamicValueNameFor,
  type LocalizedString,
} from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  PERSON,
} from '../../testing/CodebookDefinitionStoryHost.tsx';
import { EditedLabel } from '../../testing/EditedLabel.tsx';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';

function CodebookTextFieldStory({ text }: Readonly<{ text: LocalizedString }>) {
  return (
    <CodebookDefinitionStoryHost>
      <EditedLabel nodeType={PERSON} text={text} />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Codebook text field',
  component: CodebookTextFieldStory,
  parameters: {
    docs: {
      description: {
        component:
          'The label of a node type: a single line of text that belongs to the codebook. It can show the attributes and dynamic attributes of the node, those of the interview, functions, and conditional text. A dynamic attribute cannot be created from it, and a label that shows itself is reported.',
      },
    },
  },
  args: { text: { 'en-US': 'Pal' } },
  tags: ['autodocs'],
} satisfies Meta<typeof CodebookTextFieldStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The Attribute menu offers “name” and “Nickname”, but not the label itself,
 * and it has no “Create dynamic attribute”.
 */
export const OfferedValues: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('textbox', { name: 'Label' }),
    );
    await chooseFromInsertMenu(canvasElement, /^Attribute/);
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    await expect(
      await menu.findByRole('option', { name: /^Nickname/ }),
    ).toBeVisible();
    await expect(menu.getByRole('option', { name: /^name/ })).toBeVisible();
    await expect(
      menu.queryByRole('option', { name: /^label/i }),
    ).not.toBeInTheDocument();
    await expect(
      menu.queryByText('Create dynamic attribute'),
    ).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
  },
};

/** A label that shows itself. */
export const ShowsItself: Story = {
  args: {
    text: {
      'en-US': `{${dynamicValueNameFor({ kind: 'label', role: 'node' })}}`,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText('The label cannot show itself.'),
    ).toBeVisible();
  },
};
