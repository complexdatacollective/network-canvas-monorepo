import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  dynamicValueNameFor,
  heldTranslations,
  type LocalizedString,
} from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  PERSON,
} from '../../codebook/codebookDefinitionStoryHost.tsx';
import { recordOf } from '../../codebook/codebookOwners.ts';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import { testId, testVariableId } from '../../testing/testId.ts';
import { CodebookTextField } from './CodebookTextField.tsx';

const NAME = testVariableId('story/name');
const NICKNAME = testId('story/dynamic-attribute/nickname');

/**
 * The Label of the Person node type, edited as the node type editor edits it.
 * The type has an attribute, “name”, and a dynamic attribute, “Nickname”.
 */
function EditedLabel({ text }: Readonly<{ text: LocalizedString }>) {
  const [definition, setDefinition] = useState<
    Readonly<Record<string, unknown>>
  >(() => ({
    name: 'person',
    color: 'node-color-seq-1',
    icon: 'add-a-person',
    shape: { default: 'circle' },
    label: text,
    variables: { [NAME]: { name: 'name', type: 'text' } },
    dynamicAttributes: {
      [NICKNAME]: {
        name: 'Nickname',
        type: 'text',
        value: {
          value: dynamicValueNameFor({
            kind: 'attribute',
            role: 'node',
            variableId: NAME,
          }),
        },
      },
    },
  }));
  return (
    <div className="max-w-xl">
      <span id="value-label" className="mb-2 block font-semibold">
        Label
      </span>
      <CodebookTextField
        id="value"
        name="value"
        aria-labelledby="value-label"
        nodeType={PERSON}
        ownerDefinition={definition}
        codebook={undefined}
        value={heldTranslations(definition.label)}
        onChange={(next) =>
          setDefinition((current) => ({ ...current, label: next }))
        }
        onDefinitionsChange={(update) =>
          setDefinition((current) => ({
            ...current,
            ...update({
              conditions: recordOf(current.conditions),
              functions: recordOf(current.functions),
            }),
          }))
        }
      />
      <output data-testid="stored" className="mt-4 block font-mono text-xs">
        {JSON.stringify(definition.label)}
      </output>
    </div>
  );
}

function CodebookTextFieldStory({ text }: Readonly<{ text: LocalizedString }>) {
  return (
    <CodebookDefinitionStoryHost>
      <EditedLabel text={text} />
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
 * and it has no “Create dynamic attribute”. Typing changes the label.
 */
export const OfferedValues: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Label' });
    await userEvent.click(editor);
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

    await userEvent.click(editor);
    await userEvent.keyboard('!');
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent('!'),
    );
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
