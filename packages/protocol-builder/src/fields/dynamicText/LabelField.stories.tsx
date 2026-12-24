import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';

import {
  CodebookDefinitionStoryHost,
  PERSON,
} from '../../codebook/codebookDefinitionStoryHost.tsx';
import { LabelField } from './LabelField.tsx';

const STORED = {
  name: 'person',
  label: { 'en-US': 'Somebody' },
  variables: {},
};

function EditedLabel({ readOnly = false }: Readonly<{ readOnly?: boolean }>) {
  const [value, setValue] = useState<Record<string, unknown>>();
  return (
    <div className="max-w-xl">
      <UnconnectedField
        name="label"
        label="Label"
        component={LabelField}
        nodeType={PERSON}
        stored={STORED}
        value={value}
        onChange={setValue}
        readOnly={readOnly}
      />
      <output data-testid="value" className="mt-4 block font-mono text-xs">
        {JSON.stringify(value)}
      </output>
    </div>
  );
}

function LabelFieldStory({ readOnly }: Readonly<{ readOnly?: boolean }>) {
  return (
    <CodebookDefinitionStoryHost>
      <EditedLabel readOnly={readOnly} />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Label field',
  component: LabelFieldStory,
  parameters: {
    docs: {
      description: {
        component:
          'The label of a node type in the dialog that a label pill opens. Its value is the label together with the rules and functions of the node type that the label uses, so that the dialog saves or discards them together. Without a value of its own, it shows the label that the codebook has.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof LabelFieldStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The label of the codebook, changed. */
export const Changed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Label' });
    await expect(editor).toHaveTextContent('Somebody');
    await userEvent.click(editor);
    await userEvent.keyboard('!');
    await waitFor(() =>
      expect(canvas.getByTestId('value')).toHaveTextContent('!'),
    );
    await expect(canvas.getByTestId('value')).toHaveTextContent(
      '"conditions":{},"functions":{}',
    );
  },
};

/** A label that can only be read. */
export const ReadOnly: Story = {
  args: { readOnly: true },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('textbox', { name: 'Label' }),
    ).toHaveAttribute('contenteditable', 'false');
  },
};
