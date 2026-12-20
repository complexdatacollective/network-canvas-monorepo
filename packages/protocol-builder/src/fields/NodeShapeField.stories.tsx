import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, screen, userEvent, within } from 'storybook/test';

import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import type { NodeShapeReference } from '@codaco/protocol-validation';

import {
  customShapeReference,
  type CustomShapes,
  type CustomShapeUsage,
} from '../codebook/customShapes.ts';
import { ResourceClientProvider } from '../resources/client.tsx';
import { ProtocolWithShapeImages } from '../testing/ProtocolWithShapeImages.tsx';
import NodeShapeField from './NodeShapeField.tsx';

const TWO_SHAPES: CustomShapes = {
  home: { name: 'Home', asset: 'home-image' },
  school: { name: 'School', asset: 'school-image' },
};

function NodeShape({
  initialShapes,
  initialValue = 'circle',
  usage = {},
  disabled = false,
}: Readonly<{
  initialShapes?: CustomShapes;
  initialValue?: NodeShapeReference;
  usage?: Readonly<Record<string, CustomShapeUsage>>;
  disabled?: boolean;
}>) {
  const [shapes, setShapes] = useState(initialShapes);
  const [value, setValue] = useState<NodeShapeReference | undefined>(
    initialValue,
  );
  return (
    <UnconnectedField
      name="shape"
      label="Shape"
      component={NodeShapeField}
      value={value}
      onChange={setValue}
      customShapes={shapes}
      nodeColor="node-color-seq-4"
      usage={usage}
      onCustomShapesChange={(next, selected) => {
        setShapes(next);
        if (selected !== undefined) setValue(selected);
      }}
      disabled={disabled}
    />
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Node shape',
  component: NodeShape,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The default shape of a node type. “Add custom shape” adds a shape drawn from an SVG image and chooses it. Once the type has custom shapes, “Edit custom shapes” opens a list in which they are renamed and deleted.',
      },
    },
  },
  decorators: [
    (Story) => (
      <ProtocolWithShapeImages>
        <ResourceClientProvider>
          <main className="mx-auto max-w-3xl p-6">
            <Story />
          </main>
        </ResourceClientProvider>
      </ProtocolWithShapeImages>
    ),
  ],
  tags: ['autodocs'],
} satisfies Meta<typeof NodeShape>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A type with only the built-in shapes: there is nothing to edit yet. */
export const BuiltInShapesOnly: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      await canvas.findByRole('button', { name: 'Add custom shape' }),
    ).toBeEnabled();
    await expect(
      canvas.queryByRole('button', { name: 'Edit custom shapes' }),
    ).toBeNull();
  },
};

/** Adding a shape from an image in the protocol chooses the new shape. */
export const AddingAShape: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Add custom shape' }),
    );

    const dialog = within(
      await screen.findByRole('dialog', { name: 'Add a custom shape' }),
    );
    await userEvent.click(
      await dialog.findByRole('button', { name: 'school.svg' }),
    );
    // Choosing the image starts a check of it. The naming step and its button
    // appear only when the check succeeds.
    await userEvent.click(
      await dialog.findByRole('button', { name: 'Add shape' }),
    );

    await expect(
      await canvas.findByRole('radio', { name: 'Select shape school' }),
    ).toBeChecked();
    await expect(
      canvas.getByRole('button', { name: 'Edit custom shapes' }),
    ).toBeVisible();
  },
};

/** Two custom shapes, one of them the default shape. */
export const WithCustomShapes: Story = {
  args: {
    initialShapes: TWO_SHAPES,
    initialValue: customShapeReference('home'),
    usage: { home: 'default' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Edit custom shapes' }),
    );

    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );
    await expect(
      dialog.getByRole('button', { name: 'Delete shape Home' }),
    ).toHaveAttribute('aria-disabled', 'true');
    await expect(
      dialog.getByRole('button', { name: 'Delete shape School' }),
    ).not.toHaveAttribute('aria-disabled');
  },
};

/** A type that cannot be edited: the shapes are shown and nothing is offered. */
export const Locked: Story = {
  args: {
    initialShapes: TWO_SHAPES,
    disabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      await canvas.findByRole('button', { name: 'Add custom shape' }),
    ).toBeDisabled();
    await expect(
      canvas.getByRole('button', { name: 'Edit custom shapes' }),
    ).toBeDisabled();
  },
};
