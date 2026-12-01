import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, screen, userEvent, within } from 'storybook/test';

import type {
  CustomShapes,
  CustomShapeUsage,
} from '../codebook/customShapes.ts';
import { ResourceClientProvider } from '../resources/client.tsx';
import { ProtocolWithShapeImages } from '../testing/ProtocolWithShapeImages.tsx';
import EditCustomShapesDialog from './EditCustomShapesDialog.tsx';

const THREE_SHAPES: CustomShapes = {
  home: { name: 'Home', asset: 'home-image' },
  school: { name: 'School', asset: 'school-image' },
  cabin: { name: 'Cabin', asset: 'home-image' },
};

function CustomShapesList({
  initialShapes,
  usage,
  disabled = false,
  onImageReleased,
}: Readonly<{
  initialShapes: CustomShapes;
  usage: Readonly<Record<string, CustomShapeUsage>>;
  disabled?: boolean;
  onImageReleased: (asset: string) => void;
}>) {
  const [shapes, setShapes] = useState(initialShapes);
  return (
    <EditCustomShapesDialog
      open
      shapes={shapes}
      nodeColor="node-color-seq-4"
      usage={usage}
      disabled={disabled}
      onChange={setShapes}
      onImageReleased={onImageReleased}
      onAdded={() => {}}
      onExisting={() => {}}
      onClose={() => {}}
    />
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Edit custom shapes dialog',
  component: CustomShapesList,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The custom shapes of a node type, to rename or delete them or to add another. A shape that the type uses as its default shape or in its shape mapping cannot be deleted, and the reason is shown under it.',
      },
    },
  },
  args: {
    initialShapes: THREE_SHAPES,
    usage: { home: 'default', school: 'mapping' },
    onImageReleased: fn(),
  },
  decorators: [
    (Story) => (
      <ProtocolWithShapeImages>
        <ResourceClientProvider>
          <Story />
        </ResourceClientProvider>
      </ProtocolWithShapeImages>
    ),
  ],
  tags: ['autodocs'],
} satisfies Meta<typeof CustomShapesList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Shapes in use cannot be deleted; the others can. */
export const ShapesInUse: Story = {
  play: async () => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );

    await expect(
      dialog.getByRole('button', { name: 'Delete shape Home' }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole('button', { name: 'Delete shape School' }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole('button', { name: 'Delete shape Cabin' }),
    ).toBeEnabled();
  },
};

/** Renaming a shape, which refuses a name that another shape has. */
export const RenamingAShape: Story = {
  play: async () => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );
    await userEvent.click(
      dialog.getByRole('button', { name: 'Rename shape Cabin' }),
    );

    const name = dialog.getByRole('textbox', { name: 'Shape name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Home{Enter}');
    await expect(name).toHaveAttribute('aria-invalid', 'true');

    await userEvent.clear(name);
    await userEvent.type(name, 'Cottage{Enter}');
    await expect(await dialog.findByText('Cottage')).toBeVisible();
  },
};

/**
 * Deleting a shape asks first. Its image is still used by another shape, so it
 * is not given up.
 */
export const DeletingAShape: Story = {
  play: async ({ args }) => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );
    await userEvent.click(
      dialog.getByRole('button', { name: 'Delete shape Cabin' }),
    );

    const confirm = within(
      await screen.findByRole('dialog', { name: 'Delete this shape?' }),
    );
    await userEvent.click(
      confirm.getByRole('button', { name: 'Delete shape' }),
    );

    await expect(dialog.queryByText('Cabin')).toBeNull();
    await expect(args.onImageReleased).not.toHaveBeenCalled();
  },
};

/** A type that cannot be edited: the shapes are shown and nothing is offered. */
export const Locked: Story = {
  args: { disabled: true },
  play: async () => {
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit custom shapes' }),
    );

    await expect(
      dialog.getByRole('button', { name: 'Add custom shape' }),
    ).toBeDisabled();
    await expect(
      dialog.queryByRole('button', { name: 'Delete shape Cabin' }),
    ).toBeNull();
  },
};
