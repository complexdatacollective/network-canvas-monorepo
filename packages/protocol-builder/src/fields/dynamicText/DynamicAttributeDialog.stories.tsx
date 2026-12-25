import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  PERSON,
  StoredPerson,
} from '../../codebook/codebookDefinitionStoryHost.tsx';
import { CreateDynamicAttributeDialog } from './DynamicAttributeDialog.tsx';

const CREATED = testId('story/dynamic-attribute/created');

/**
 * “Create dynamic attribute” in the Attribute menu of the text of a stage
 * about a Person node: the dialog, and the name by which the text then
 * shows the new dynamic attribute.
 */
function CreateFromText() {
  // Mounted while it is open, as the protocol builder mounts it: each
  // creation starts from the codebook as it is then.
  const [open, setOpen] = useState<boolean>();
  const [inserted, setInserted] = useState<string>();
  return (
    <>
      <Button onClick={() => setOpen(true)}>Create dynamic attribute</Button>
      {open !== undefined && (
        <CreateDynamicAttributeDialog
          open={open}
          onClose={() => setOpen(false)}
          onExitComplete={() => setOpen(undefined)}
          owner={{ role: 'node', entity: 'node', type: PERSON }}
          dynamicAttributeId={CREATED}
          onCreated={setInserted}
        />
      )}
      <output data-testid="inserted" className="ms-4">
        {inserted ?? 'nothing inserted'}
      </output>
      <StoredPerson />
    </>
  );
}

function CreateDynamicAttributeStory() {
  return (
    <CodebookDefinitionStoryHost>
      <CreateFromText />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Dynamic attribute dialog',
  component: CreateDynamicAttributeStory,
  parameters: {
    docs: {
      description: {
        component:
          'The dialog that creates a dynamic attribute from the Attribute menu of text: its name, an optional description, and its value, a single line of text that can contain attributes and logic. The name must be new among the attributes and dynamic attributes of the type, and “Label” is the name of every node type’s label. “Create and insert” adds it to the codebook and puts its pill in the text.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof CreateDynamicAttributeStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The name is checked: “Label” and an attribute's name are refused. Each
 * problem goes as soon as its field is fixed. A new name and a value create
 * the dynamic attribute and insert it.
 */
export const CreateAndInsert: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent('"label":'),
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Create dynamic attribute' }),
    );
    const dialog = within(
      await body.findByRole('dialog', { name: 'Create a dynamic attribute' }),
    );
    await expect(
      dialog.getByText(
        'The new dynamic attribute is added to the person node type, and you can use it in any stage.',
      ),
    ).toBeVisible();
    const name = dialog.getByRole('textbox', { name: 'Name' });
    const submit = dialog.getByRole('button', { name: 'Create and insert' });

    await userEvent.type(name, 'Label');
    await userEvent.click(submit);
    await expect(
      await dialog.findByText(
        'The name “label” is reserved for the label that every node type has. Choose another name.',
      ),
    ).toBeVisible();

    await userEvent.clear(name);
    await userEvent.type(name, 'age');
    await userEvent.click(submit);
    await expect(
      await dialog.findByText(
        'An attribute or a dynamic attribute named “age” already exists.',
      ),
    ).toBeVisible();

    await userEvent.clear(name);
    await userEvent.type(name, 'Nickname');
    // A problem goes as soon as the field it is about is fixed, before the
    // next press of the button.
    await waitFor(() =>
      expect(
        dialog.queryByText(
          'An attribute or a dynamic attribute named “age” already exists.',
        ),
      ).toBeNull(),
    );
    await userEvent.click(submit);
    await expect(await dialog.findByText('Enter a value.')).toBeVisible();

    await userEvent.click(dialog.getByRole('textbox', { name: /Value/ }));
    await userEvent.keyboard('Pal');
    await waitFor(() =>
      expect(dialog.queryByText('Enter a value.')).toBeNull(),
    );
    await userEvent.click(submit);
    await waitFor(() =>
      expect(canvas.getByTestId('inserted')).toHaveTextContent(
        dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: 'node',
          id: CREATED,
        }),
      ),
    );
    await expect(canvas.getByTestId('stored')).toHaveTextContent(
      '{"name":"Nickname","text":{"en-US":"Pal"}}',
    );
  },
};
